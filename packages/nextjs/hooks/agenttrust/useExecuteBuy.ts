"use client";

import { useCallback, useState } from "react";
import { BaseError, ContractFunctionRevertedError, parseEventLogs } from "viem";
import { useAccount, useChainId, usePublicClient, useWriteContract } from "wagmi";
import { BuyParams, MinOuts, TradeResult } from "~~/lib/types";
import { contracts } from "~~/utils/scaffold-eth/contract";

export type ExecuteBuyStep = "idle" | "previewing" | "simulating" | "awaiting_signature" | "pending_receipt" | "done";

export interface PreviewCheckResult {
  matches: boolean;
  onChain?: {
    priceFloor: bigint;
    userApproved: bigint;
    effective: bigint;
  };
  error?: string;
}

export interface UseExecuteBuyParams {
  chainId?: number;
}

function toContractBuyParams(p: BuyParams) {
  return {
    requestId: p.requestId,
    amountIn: BigInt(p.amountIn),
    maxUsdcPerEthX6: BigInt(p.maxUsdcPerEthX6),
    quoteOut: BigInt(p.quoteOut),
    maxSlippageBps: p.maxSlippageBps,
    deadline: BigInt(p.deadline),
  } as const;
}

function isWalletRejected(err: unknown): boolean {
  if (err instanceof BaseError) {
    const rejected = err.walk(
      e =>
        (e as { name?: string; code?: number })?.name === "UserRejectedRequestError" ||
        (e as { code?: number })?.code === 4001,
    );
    if (rejected) return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /user rejected|user denied|rejected the request/i.test(msg);
}

function extractFallbackError(err: unknown): string {
  if (err instanceof BaseError) {
    const revertErr = err.walk(e => e instanceof ContractFunctionRevertedError);
    if (revertErr instanceof ContractFunctionRevertedError && revertErr.data?.errorName) {
      return revertErr.data.errorName;
    }
    return err.shortMessage || err.message;
  }
  return err instanceof Error ? err.message : "Transaction failed.";
}

/**
 * Verifies on-chain previewMinOut against the approval summary, runs simulateContract,
 * submits TradeVault.executeBuy, waits for receipt, and returns a normalized TradeResult.
 */
export function useExecuteBuy(params: UseExecuteBuyParams = {}) {
  const { address: accountAddress } = useAccount();
  const connectedChainId = useChainId();
  const activeChainId = params.chainId ?? connectedChainId;
  const publicClient = usePublicClient({ chainId: activeChainId });
  const { writeContractAsync } = useWriteContract();

  const [step, setStep] = useState<ExecuteBuyStep>("idle");
  const [isPreviewVerified, setIsPreviewVerified] = useState(false);
  const [previewMismatch, setPreviewMismatch] = useState(false);
  const [txHash, setTxHash] = useState<`0x${string}` | undefined>(undefined);
  const [tradeResult, setTradeResult] = useState<TradeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const tradeVault = contracts?.[activeChainId]?.TradeVault;

  const reset = useCallback(() => {
    setStep("idle");
    setIsPreviewVerified(false);
    setPreviewMismatch(false);
    setTxHash(undefined);
    setTradeResult(null);
    setError(null);
  }, []);

  const verifyPreview = useCallback(
    async (buyParams: BuyParams, minOuts: MinOuts): Promise<PreviewCheckResult> => {
      if (!publicClient || !tradeVault) {
        return { matches: false, error: "TradeVault contract is not available on this network." };
      }
      try {
        const raw = await publicClient.readContract({
          address: tradeVault.address,
          abi: tradeVault.abi,
          functionName: "previewMinOut",
          args: [toContractBuyParams(buyParams)],
        });

        if (!Array.isArray(raw) || raw.length !== 3) {
          return { matches: false, error: "Unexpected previewMinOut response from TradeVault." };
        }

        const priceFloor = BigInt(raw[0]);
        const userApproved = BigInt(raw[1]);
        const effective = BigInt(raw[2]);
        const matches =
          priceFloor === BigInt(minOuts.priceFloorMinOutWethWei) &&
          userApproved === BigInt(minOuts.userApprovedMinOutWethWei) &&
          effective === BigInt(minOuts.effectiveMinOutWethWei);

        setIsPreviewVerified(matches);
        setPreviewMismatch(!matches);

        return {
          matches,
          onChain: { priceFloor, userApproved, effective },
          error: matches ? undefined : "On-chain previewMinOut does not match the approval summary.",
        };
      } catch (err) {
        setIsPreviewVerified(false);
        return { matches: false, error: extractFallbackError(err) };
      }
    },
    [publicClient, tradeVault],
  );

  const executeBuy = useCallback(
    async (buyParams: BuyParams, minOuts: MinOuts): Promise<TradeResult> => {
      setError(null);
      setTradeResult(null);
      setTxHash(undefined);

      if (!accountAddress) {
        const msg = "Please connect your wallet before executing the swap.";
        const res: TradeResult = { status: "CONTRACT_REVERTED", revertReason: msg };
        setError(msg);
        setTradeResult(res);
        setStep("done");
        return res;
      }
      if (!publicClient || !tradeVault) {
        const msg = "TradeVault is not deployed or client is unavailable on the selected network.";
        const res: TradeResult = { status: "CONTRACT_REVERTED", revertReason: msg };
        setError(msg);
        setTradeResult(res);
        setStep("done");
        return res;
      }

      // 1. Mandatory previewMinOut parity check before simulation/signing
      setStep("previewing");
      const preview = await verifyPreview(buyParams, minOuts);
      if (!preview.matches) {
        const msg = preview.error ?? "On-chain previewMinOut mismatch with approval summary.";
        const res: TradeResult = { status: "CONTRACT_REVERTED", revertReason: msg };
        setError(msg);
        setTradeResult(res);
        setStep("done");
        return res;
      }

      // 2. Mandatory simulateContract check
      setStep("simulating");
      const contractArgs = [toContractBuyParams(buyParams)] as const;
      let simulatedRequest;
      let simulatedOut: bigint | undefined;
      try {
        const sim = await publicClient.simulateContract({
          account: accountAddress,
          address: tradeVault.address,
          abi: tradeVault.abi,
          functionName: "executeBuy",
          args: contractArgs,
        });
        simulatedRequest = sim.request;
        if (typeof sim.result === "bigint") {
          simulatedOut = sim.result;
        }
      } catch (err) {
        const reason = `Simulation rejected: ${extractFallbackError(err)}`;
        const res: TradeResult = { status: "CONTRACT_REVERTED", revertReason: reason };
        setError(reason);
        setTradeResult(res);
        setStep("done");
        return res;
      }

      // 3. Submit transaction & wait for receipt
      try {
        setStep("awaiting_signature");
        const hash = await writeContractAsync(simulatedRequest);
        setTxHash(hash);

        setStep("pending_receipt");
        const receipt = await publicClient.waitForTransactionReceipt({ hash });

        if (receipt.status !== "success") {
          const reason = "TradeVault transaction reverted on-chain.";
          const res: TradeResult = {
            status: "CONTRACT_REVERTED",
            txHash: hash,
            blockNumber: receipt.blockNumber.toString(),
            revertReason: reason,
          };
          setError(reason);
          setTradeResult(res);
          setStep("done");
          return res;
        }

        let amountOutWethWei = simulatedOut?.toString();
        try {
          const parsed = parseEventLogs({
            abi: tradeVault.abi,
            eventName: "SwapExecuted",
            logs: receipt.logs,
          });
          const swapEvent = parsed[0] as { args?: { amountOut?: bigint } } | undefined;
          if (swapEvent?.args?.amountOut !== undefined) {
            amountOutWethWei = swapEvent.args.amountOut.toString();
          }
        } catch {
          // Keep simulatedOut fallback if log decoding is unavailable
        }

        const res: TradeResult = {
          status: "CONFIRMED",
          txHash: hash,
          blockNumber: receipt.blockNumber.toString(),
          amountOutWethWei,
        };
        setTradeResult(res);
        setStep("done");
        return res;
      } catch (err) {
        if (isWalletRejected(err)) {
          const msg = "Transaction signature was rejected in your wallet.";
          const res: TradeResult = { status: "USER_REJECTED", revertReason: msg };
          setError(msg);
          setTradeResult(res);
          setStep("done");
          return res;
        }
        const reason = extractFallbackError(err);
        const res: TradeResult = { status: "CONTRACT_REVERTED", revertReason: reason };
        setError(reason);
        setTradeResult(res);
        setStep("done");
        return res;
      }
    },
    [accountAddress, publicClient, tradeVault, verifyPreview, writeContractAsync],
  );

  return {
    tradeVaultAddress: tradeVault?.address,
    step,
    isExecuting: step !== "idle" && step !== "done",
    isPreviewVerified,
    previewMismatch,
    txHash,
    tradeResult,
    error,
    verifyPreview,
    executeBuy,
    reset,
  };
}

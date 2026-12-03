"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Address, formatUnits, isAddress, zeroAddress } from "viem";
import { useAccount, useChainId, usePublicClient, useReadContract } from "wagmi";
import { ApprovalSummary } from "~~/components/agenttrust/ApprovalSummary";
import { DecisionReceipt } from "~~/components/agenttrust/DecisionReceipt";
import { TxStatus } from "~~/components/agenttrust/TxStatus";
import { RainbowKitCustomConnectButton } from "~~/components/scaffold-eth";
import { useExecuteBuy } from "~~/hooks/agenttrust/useExecuteBuy";
import { useUsdcAllowance } from "~~/hooks/agenttrust/useUsdcAllowance";
import { USDC_DECIMALS, WETH_DECIMALS } from "~~/lib/constants";
import { formatContractError } from "~~/lib/contract-errors";
import type { AnalysisResult } from "~~/lib/types";
import { contracts } from "~~/utils/scaffold-eth/contract";

type SimulationState = "idle" | "checking" | "ready" | "rejected";

export function TradeActions({ analysis }: { analysis: AnalysisResult }) {
  const { address: accountAddress, isConnected, chain } = useAccount();
  const connectedChainId = useChainId();
  const activeChainId = chain?.id ?? connectedChainId;
  const publicClient = usePublicClient({ chainId: activeChainId });

  const buyParams = analysis.buyParams;
  const minOuts = analysis.minOuts;

  const tradeVault = contracts?.[activeChainId]?.TradeVault;

  const { data: rawVaultUsdc, isLoading: isLoadingVaultUsdc } = useReadContract({
    address: tradeVault?.address,
    abi: tradeVault?.abi,
    functionName: "USDC",
    chainId: activeChainId,
    query: {
      enabled: Boolean(tradeVault?.address),
    },
  });

  const vaultUsdcAddress: Address | undefined =
    typeof rawVaultUsdc === "string" && isAddress(rawVaultUsdc) && rawVaultUsdc !== zeroAddress
      ? (rawVaultUsdc as Address)
      : undefined;

  const quoteTokenIn = analysis.quote?.tokenIn;
  const quoteTokenMismatch = Boolean(
    vaultUsdcAddress &&
    quoteTokenIn &&
    quoteTokenIn !== zeroAddress &&
    quoteTokenIn.toLowerCase() !== vaultUsdcAddress.toLowerCase(),
  );

  const {
    allowance,
    hasEnoughAllowance,
    needsApproval,
    isLoadingAllowance,
    isApproving,
    isWaitingReceipt,
    approveTxHash,
    error: allowanceError,
    approve,
    refetchAllowance,
  } = useUsdcAllowance({
    amountIn: buyParams?.amountIn,
    usdcAddress: vaultUsdcAddress,
    chainId: activeChainId,
  });

  const {
    tradeVaultAddress,
    step: executeStep,
    isExecuting,
    isPreviewVerified,
    previewMismatch,
    txHash,
    tradeResult,
    error: executeError,
    verifyPreview,
    executeBuy,
    reset: resetExecute,
  } = useExecuteBuy({ chainId: activeChainId });

  const [simState, setSimState] = useState<SimulationState>("idle");
  const [simError, setSimError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const preflightRunIdRef = useRef(0);

  const contractBuyParams = useMemo(() => {
    if (!buyParams) return null;
    return {
      requestId: buyParams.requestId,
      amountIn: BigInt(buyParams.amountIn),
      maxUsdcPerEthX6: BigInt(buyParams.maxUsdcPerEthX6),
      quoteOut: BigInt(buyParams.quoteOut),
      maxSlippageBps: buyParams.maxSlippageBps,
      deadline: BigInt(buyParams.deadline),
    } as const;
  }, [buyParams]);

  const runPreflightGuards = useCallback(async () => {
    const runId = ++preflightRunIdRef.current;

    if (
      !isConnected ||
      !accountAddress ||
      !vaultUsdcAddress ||
      quoteTokenMismatch ||
      !hasEnoughAllowance ||
      !buyParams ||
      !minOuts ||
      !contractBuyParams ||
      !publicClient ||
      !tradeVault
    ) {
      setSimState("idle");
      setSimError(null);
      setPreviewError(null);
      return;
    }

    setSimState("checking");
    setSimError(null);
    setPreviewError(null);

    const preview = await verifyPreview(buyParams, minOuts);
    if (preflightRunIdRef.current !== runId) return;
    if (!preview.matches) {
      setPreviewError(preview.error ?? "On-chain previewMinOut does not match the approval summary.");
      setSimState("rejected");
      return;
    }

    try {
      await publicClient.simulateContract({
        account: accountAddress,
        address: tradeVault.address,
        abi: tradeVault.abi,
        functionName: "executeBuy",
        args: [contractBuyParams],
      });
      if (preflightRunIdRef.current !== runId) return;
      setSimState("ready");
    } catch (err) {
      if (preflightRunIdRef.current !== runId) return;
      setSimError(`Simulation rejected: ${formatContractError(err)}`);
      setSimState("rejected");
    }
  }, [
    isConnected,
    accountAddress,
    vaultUsdcAddress,
    quoteTokenMismatch,
    hasEnoughAllowance,
    buyParams,
    minOuts,
    contractBuyParams,
    publicClient,
    tradeVault,
    verifyPreview,
  ]);

  useEffect(() => {
    resetExecute();
    setSimState("idle");
    setSimError(null);
    setPreviewError(null);
  }, [analysis.analysisId, accountAddress, activeChainId, resetExecute]);

  useEffect(() => {
    if (tradeResult?.status === "CONFIRMED") return;
    void runPreflightGuards();
    return () => {
      preflightRunIdRef.current += 1;
    };
  }, [runPreflightGuards, tradeResult?.status]);

  if (analysis.decision.decision !== "PROPOSED" || !buyParams || !minOuts) {
    return (
      <p role="status" className="alert alert-warning">
        Trade execution is unavailable because the analysis decision is {analysis.decision.decision}.
      </p>
    );
  }

  const networkName = chain?.name ?? (activeChainId === 31337 ? "Anvil Localhost (31337)" : `Chain ${activeChainId}`);
  const isMockAnalysis =
    analysis.market?.source === "mock" ||
    analysis.quote?.poolFee === 0 ||
    Boolean(analysis.quote?.quoteId?.startsWith("mock-"));
  const formattedAmount = formatUnits(BigInt(buyParams.amountIn), USDC_DECIMALS);

  const canSign =
    isConnected &&
    Boolean(vaultUsdcAddress) &&
    !quoteTokenMismatch &&
    hasEnoughAllowance &&
    Boolean(tradeVaultAddress) &&
    isPreviewVerified &&
    !previewMismatch &&
    simState === "ready" &&
    !isExecuting &&
    tradeResult?.status !== "CONFIRMED";

  const signButtonLabel =
    executeStep === "previewing"
      ? "Verifying previewMinOut..."
      : executeStep === "simulating"
        ? "Simulating swap..."
        : executeStep === "awaiting_signature"
          ? "Confirm swap in wallet..."
          : executeStep === "pending_receipt"
            ? "Waiting for confirmation..."
            : simState === "checking"
              ? "Checking previewMinOut & simulation..."
              : tradeResult?.status === "CONFIRMED"
                ? "Trade confirmed"
                : "Sign trade";

  const handleExecuteBuy = async () => {
    const res = await executeBuy(buyParams, minOuts);
    if (res.status === "CONFIRMED") {
      await refetchAllowance();
    }
  };

  const displayTxResult =
    executeStep === "pending_receipt" && txHash ? { status: "SUBMITTED" as const, txHash } : tradeResult;

  return (
    <div className="flex flex-col gap-4">
      <ApprovalSummary buyParams={buyParams} minOuts={minOuts} network={networkName} simulated={isMockAnalysis} />

      <section aria-label="Trade execution" className="card border border-base-300 bg-base-100">
        <div className="card-body gap-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="card-title">Execute trade</h2>
            {isConnected && vaultUsdcAddress && allowance !== undefined && (
              <span className="text-sm text-base-content/70 tabular-nums">
                Current USDC allowance: {formatUnits(allowance, USDC_DECIMALS)} USDC
              </span>
            )}
          </div>

          {!isConnected ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="m-0 text-sm text-base-content/80">Connect your test wallet to approve USDC and sign.</p>
              <RainbowKitCustomConnectButton />
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {needsApproval && tradeResult?.status !== "CONFIRMED" && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={
                    !vaultUsdcAddress ||
                    isLoadingVaultUsdc ||
                    quoteTokenMismatch ||
                    isLoadingAllowance ||
                    isApproving ||
                    isWaitingReceipt
                  }
                  onClick={() => void approve()}
                >
                  {isLoadingVaultUsdc
                    ? "Loading vault USDC..."
                    : isApproving
                      ? "Confirm approval in wallet..."
                      : isWaitingReceipt
                        ? "Waiting for approval receipt..."
                        : `Approve ${formattedAmount} USDC`}
                </button>
              )}

              {Boolean(vaultUsdcAddress) && hasEnoughAllowance && (
                <>
                  <span role="status" className="badge badge-success">
                    USDC allowance ready ({formattedAmount} USDC)
                  </span>

                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!canSign}
                    onClick={() => void handleExecuteBuy()}
                  >
                    {signButtonLabel}
                  </button>

                  {tradeResult?.status !== "CONFIRMED" && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={quoteTokenMismatch || simState === "checking" || isExecuting}
                      onClick={() => void runPreflightGuards()}
                    >
                      Re-check simulation
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {quoteTokenMismatch && (
            <p role="alert" className="alert alert-error py-2 text-sm">
              Quote token does not match the vault&apos;s USDC
            </p>
          )}

          {isConnected &&
            Boolean(vaultUsdcAddress) &&
            !quoteTokenMismatch &&
            hasEnoughAllowance &&
            isPreviewVerified &&
            !previewMismatch &&
            simState === "ready" &&
            tradeResult?.status !== "CONFIRMED" && (
              <p role="status" className="m-0 text-xs text-success">
                On-chain previewMinOut matches approval summary and simulateContract succeeded.
              </p>
            )}

          {tradeResult?.status === "CONFIRMED" && tradeResult.amountOutWethWei && (
            <p role="status" className="m-0 text-sm font-medium text-success tabular-nums">
              Received {formatUnits(BigInt(tradeResult.amountOutWethWei), WETH_DECIMALS)} WETH
            </p>
          )}

          {approveTxHash && (
            <p className="m-0 break-all text-xs text-base-content/70">
              Approval tx: <code>{approveTxHash}</code>
            </p>
          )}

          {allowanceError && (
            <p role="alert" className="alert alert-error py-2 text-sm">
              {allowanceError}
            </p>
          )}

          {previewError && (
            <p role="alert" className="alert alert-error py-2 text-sm">
              {previewError}
            </p>
          )}

          {simError && (
            <p role="alert" className="alert alert-error py-2 text-sm">
              {simError}
            </p>
          )}

          {executeError && executeError !== simError && (
            <p role="alert" className="alert alert-error py-2 text-sm">
              {executeError}
            </p>
          )}
        </div>
      </section>

      {displayTxResult && <TxStatus result={displayTxResult} chain={chain} simulated={false} />}

      {tradeResult && (
        <DecisionReceipt analysis={analysis} txHash={tradeResult.txHash} chain={chain} simulated={false} />
      )}
    </div>
  );
}

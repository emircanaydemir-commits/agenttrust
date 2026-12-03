"use client";

import { useCallback, useMemo, useState } from "react";
import { Address, BaseError, erc20Abi } from "viem";
import { useAccount, useChainId, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { contracts } from "~~/utils/scaffold-eth/contract";

export interface UseUsdcAllowanceParams {
  /** Required USDC amount in raw 6-decimal units (string or bigint). */
  amountIn?: string | bigint | null;
  /** Optional explicit USDC token address (overrides deployedContracts lookup). */
  usdcAddress?: Address;
  /** Optional explicit spender address (defaults to deployed TradeVault). */
  spenderAddress?: Address;
  /** Optional chainId override (defaults to active wallet/configured chainId). */
  chainId?: number;
}

export interface ApproveResult {
  approved: boolean;
  userRejected?: boolean;
  txHash?: `0x${string}`;
  error?: string;
}

function toBigIntSafe(value?: string | bigint | null): bigint {
  if (value === undefined || value === null || value === "") return 0n;
  try {
    return typeof value === "bigint" ? value : BigInt(value);
  } catch {
    return 0n;
  }
}

function isWalletRejection(err: unknown): boolean {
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

/**
 * Reads the connected user's USDC allowance for TradeVault and requests
 * exact-amount approval (never unlimited) when allowance is insufficient.
 */
export function useUsdcAllowance(params: UseUsdcAllowanceParams = {}) {
  const { address: accountAddress } = useAccount();
  const connectedChainId = useChainId();
  const activeChainId = params.chainId ?? connectedChainId;
  const publicClient = usePublicClient({ chainId: activeChainId });
  const { writeContractAsync } = useWriteContract();

  const [isApproving, setIsApproving] = useState(false);
  const [isWaitingReceipt, setIsWaitingReceipt] = useState(false);
  const [approveTxHash, setApproveTxHash] = useState<`0x${string}` | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const chainContracts = contracts?.[activeChainId];
  const usdcAddress: Address | undefined =
    params.usdcAddress ?? chainContracts?.USDC?.address ?? chainContracts?.MockUSDC?.address;
  const spenderAddress: Address | undefined = params.spenderAddress ?? chainContracts?.TradeVault?.address;

  const requiredAmount = useMemo(() => toBigIntSafe(params.amountIn), [params.amountIn]);

  const {
    data: allowance,
    isLoading: isLoadingAllowance,
    refetch: refetchAllowance,
  } = useReadContract({
    address: usdcAddress,
    abi: erc20Abi,
    functionName: "allowance",
    args: accountAddress && spenderAddress ? [accountAddress, spenderAddress] : undefined,
    chainId: activeChainId,
    query: {
      enabled: Boolean(accountAddress && usdcAddress && spenderAddress),
    },
  });

  const hasEnoughAllowance = useMemo(() => {
    if (allowance === undefined || requiredAmount <= 0n) return false;
    return allowance >= requiredAmount;
  }, [allowance, requiredAmount]);

  const needsApproval = useMemo(() => {
    if (requiredAmount <= 0n) return false;
    if (allowance === undefined) return true;
    return allowance < requiredAmount;
  }, [allowance, requiredAmount]);

  const resetError = useCallback(() => {
    setError(null);
  }, []);

  const approve = useCallback(
    async (overrideAmountIn?: string | bigint): Promise<ApproveResult> => {
      setError(null);

      if (!accountAddress) {
        const msg = "Please connect your wallet before approving USDC.";
        setError(msg);
        return { approved: false, error: msg };
      }
      if (!publicClient) {
        const msg = "Blockchain client is not ready for the selected network.";
        setError(msg);
        return { approved: false, error: msg };
      }
      if (!usdcAddress || !spenderAddress) {
        const msg = "USDC or TradeVault contract address is not available on this network.";
        setError(msg);
        return { approved: false, error: msg };
      }

      const amountToApprove = overrideAmountIn !== undefined ? toBigIntSafe(overrideAmountIn) : requiredAmount;
      if (amountToApprove <= 0n) {
        const msg = "Approval amount must be greater than zero.";
        setError(msg);
        return { approved: false, error: msg };
      }

      try {
        setIsApproving(true);
        const { request } = await publicClient.simulateContract({
          account: accountAddress,
          address: usdcAddress,
          abi: erc20Abi,
          functionName: "approve",
          args: [spenderAddress, amountToApprove],
        });

        const hash = await writeContractAsync(request);
        setApproveTxHash(hash);
        setIsApproving(false);
        setIsWaitingReceipt(true);

        const receipt = await publicClient.waitForTransactionReceipt({ hash });
        await refetchAllowance();

        if (receipt.status !== "success") {
          const msg = "USDC approval transaction reverted on-chain.";
          setError(msg);
          return { approved: false, txHash: hash, error: msg };
        }

        return { approved: true, txHash: hash };
      } catch (err) {
        if (isWalletRejection(err)) {
          const msg = "USDC approval was rejected in your wallet.";
          setError(msg);
          return { approved: false, userRejected: true, error: msg };
        }
        const msg = err instanceof Error ? err.message : "Failed to approve USDC spending.";
        setError(msg);
        return { approved: false, error: msg };
      } finally {
        setIsApproving(false);
        setIsWaitingReceipt(false);
      }
    },
    [accountAddress, publicClient, usdcAddress, spenderAddress, requiredAmount, writeContractAsync, refetchAllowance],
  );

  return {
    usdcAddress,
    spenderAddress,
    allowance,
    requiredAmount,
    hasEnoughAllowance,
    needsApproval,
    isLoadingAllowance,
    isApproving,
    isWaitingReceipt,
    approveTxHash,
    error,
    approve,
    refetchAllowance,
    resetError,
  };
}

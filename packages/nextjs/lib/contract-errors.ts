import { BaseError, ContractFunctionRevertedError, formatEther } from "viem";

/**
 * User-friendly English messages for ITradeVault, adapter, OpenZeppelin, and ERC-20 errors.
 */
export const CONTRACT_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  DeadlineExpired: "The transaction deadline has expired. Please run a fresh analysis before signing.",
  InvalidAmount: "The USDC trade amount is invalid or exceeds the 1,000 USDC per-trade limit.",
  InvalidPrice: "The maximum ETH price or quoted WETH output must be greater than zero.",
  SlippageTooHigh: "Slippage tolerance exceeds the maximum allowed limit (5%).",
  RequestAlreadyExecuted: "This trade request has already been executed. Please run a new analysis.",
  InsufficientOutput:
    "Actual WETH output was below your minimum required amount, so the trade was reverted for your protection.",
  NotAuthorizedAgent: "This agent wallet is not authorized to trade on your behalf.",
  PolicyExpired: "Your autonomous trading policy has expired.",
  PolicyLimitExceeded: "This trade exceeds your autonomous per-trade, daily, price, or slippage limit.",
  InvalidAdapterConfig: "TradeVault router adapter configuration is invalid.",
  EnforcedPause: "TradeVault is currently paused by the contract owner.",
  OwnableUnauthorizedAccount: "Only the contract owner is authorized to perform this action.",
  ReentrancyGuardReentrantCall: "Reentrant call blocked by TradeVault security guard.",
  ERC20InsufficientAllowance: "USDC spending allowance is insufficient. Please approve the trade amount first.",
  ERC20InsufficientBalance: "Insufficient USDC balance in your wallet for this trade.",
  SafeERC20FailedOperation: "Token transfer or approval failed inside TradeVault.",
};

/**
 * Returns true if the error corresponds to a wallet signature rejection by the user.
 */
export function isUserRejectedError(error: unknown): boolean {
  if (error instanceof BaseError) {
    const rejected = error.walk(
      err =>
        (err as { name?: string; code?: number })?.name === "UserRejectedRequestError" ||
        (err as { code?: number })?.code === 4001,
    );
    if (rejected) return true;
  }
  const msg = error instanceof Error ? error.message : String(error);
  return /user rejected|user denied|rejected the request/i.test(msg);
}

/**
 * Extracts a Solidity custom error name if present in a viem error chain or error message.
 */
export function extractContractErrorName(error: unknown): string | undefined {
  if (error instanceof BaseError) {
    const revertError = error.walk(err => err instanceof ContractFunctionRevertedError);
    if (revertError instanceof ContractFunctionRevertedError && revertError.data?.errorName) {
      return revertError.data.errorName;
    }
  }

  const msg = error instanceof Error ? error.message : String(error);
  for (const errorName of Object.keys(CONTRACT_ERROR_MESSAGES)) {
    if (msg.includes(errorName)) {
      return errorName;
    }
  }
  return undefined;
}

/**
 * Translates contract, simulation, or wallet errors into user-friendly English messages.
 */
export function formatContractError(error: unknown): string {
  if (isUserRejectedError(error)) {
    return "Transaction signature was rejected in your wallet.";
  }

  if (error instanceof BaseError) {
    const revertError = error.walk(err => err instanceof ContractFunctionRevertedError);
    if (revertError instanceof ContractFunctionRevertedError && revertError.data) {
      const { errorName, args } = revertError.data;
      if (errorName === "InsufficientOutput" && Array.isArray(args) && args.length >= 2) {
        const received = typeof args[0] === "bigint" ? formatEther(args[0]) : String(args[0]);
        const required = typeof args[1] === "bigint" ? formatEther(args[1]) : String(args[1]);
        return `Actual WETH output (${received} WETH) was below your minimum required (${required} WETH), so the trade was reverted.`;
      }
      if (errorName && CONTRACT_ERROR_MESSAGES[errorName]) {
        return CONTRACT_ERROR_MESSAGES[errorName];
      }
      if (errorName) {
        return `Contract reverted with error: ${errorName}.`;
      }
    }
  }

  const knownName = extractContractErrorName(error);
  if (knownName && CONTRACT_ERROR_MESSAGES[knownName]) {
    return CONTRACT_ERROR_MESSAGES[knownName];
  }

  if (error instanceof BaseError) {
    return error.shortMessage || error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "An unexpected blockchain error occurred.";
}

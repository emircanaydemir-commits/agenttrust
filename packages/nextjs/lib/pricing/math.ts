/**
 * TypeScript twin of packages/foundry/contracts/libraries/PriceMath.sol.
 * MUST stay bit-for-bit identical: both are tested against packages/shared/vectors/price-math.json.
 *
 * - bigint only (no number for token amounts or prices).
 * - Inputs behave like Solidity uint256: negative values or values > 2^256-1 throw.
 * - Errors mirror the Solidity library: DivisionByZero, InvalidSlippageBps.
 */
import { BPS_DENOMINATOR, MAX_SLIPPAGE_BPS, ONE_ETHER_WEI } from "../constants";
import type { MinOuts } from "../types";

const UINT256_MAX = (1n << 256n) - 1n;
const BPS = BigInt(BPS_DENOMINATOR);

export type PriceMathErrorCode = "DivisionByZero" | "InvalidSlippageBps" | "InvalidUint";

export class PriceMathError extends Error {
  constructor(
    public readonly code: PriceMathErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = "PriceMathError";
  }
}

function assertUint(value: bigint, label: string): void {
  if (value < 0n || value > UINT256_MAX) {
    throw new PriceMathError("InvalidUint", `${label} must be a uint256`);
  }
}

/** Solidity checked multiplication: throws instead of overflowing uint256. */
function mul(a: bigint, b: bigint): bigint {
  const r = a * b;
  assertUint(r, "product");
  return r;
}

/** ceil(a / b). Throws DivisionByZero if b == 0; returns 0 when a == 0. */
export function ceilDiv(a: bigint, b: bigint): bigint {
  assertUint(a, "a");
  assertUint(b, "b");
  if (b === 0n) throw new PriceMathError("DivisionByZero");
  if (a === 0n) return 0n;
  return (a - 1n) / b + 1n;
}

/** Minimum WETH (wei) that respects the user's max USDC/ETH price: ceil(amountIn * 1e18 / maxUsdcPerEthX6). */
export function priceFloorMinOut(amountIn: bigint, maxUsdcPerEthX6: bigint): bigint {
  return ceilDiv(mul(amountIn, ONE_ETHER_WEI), maxUsdcPerEthX6);
}

/** Minimum WETH (wei) from the quote minus max slippage: ceil(quoteOut * (10000 - bps) / 10000). */
export function userApprovedMinOut(quoteOut: bigint, maxSlippageBps: number): bigint {
  if (!Number.isInteger(maxSlippageBps) || maxSlippageBps < 0 || maxSlippageBps > MAX_SLIPPAGE_BPS) {
    throw new PriceMathError("InvalidSlippageBps");
  }
  return ceilDiv(mul(quoteOut, BPS - BigInt(maxSlippageBps)), BPS);
}

/** The stricter (higher) of the two minimums. */
export function effectiveMinOut(priceFloor: bigint, userApproved: bigint): bigint {
  return priceFloor >= userApproved ? priceFloor : userApproved;
}

/** "Quoted buy price": USDC per 1 ETH (6 decimals), rounded up: ceil(amountIn * 1e18 / quoteOut). */
export function quotedUsdcPerEthX6(amountIn: bigint, quoteOut: bigint): bigint {
  return ceilDiv(mul(amountIn, ONE_ETHER_WEI), quoteOut);
}

/** All three minimums at once, as raw-unit strings (MinOuts shape from lib/types). */
export function computeMinOuts(
  amountIn: bigint,
  maxUsdcPerEthX6: bigint,
  quoteOut: bigint,
  maxSlippageBps: number,
): MinOuts {
  const floor = priceFloorMinOut(amountIn, maxUsdcPerEthX6);
  const approved = userApprovedMinOut(quoteOut, maxSlippageBps);
  return {
    priceFloorMinOutWethWei: floor.toString(),
    userApprovedMinOutWethWei: approved.toString(),
    effectiveMinOutWethWei: effectiveMinOut(floor, approved).toString(),
  };
}

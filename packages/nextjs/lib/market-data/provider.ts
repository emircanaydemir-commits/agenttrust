import { MAX_MARKET_DATA_AGE_S } from "~~/lib/constants";
import type { MarketSnapshot, ReasonCode } from "~~/lib/types";

/**
 * Market data adapter contract (ARCHITECTURE.md 7.2).
 * getSnapshot may throw a MarketDataError; analyze catches it and turns it into a data issue.
 */
export interface MarketDataProvider {
  getSnapshot(): Promise<MarketSnapshot>;
}

export type MarketDataErrorCode = "MARKET_DATA_UNAVAILABLE" | "INVALID_DATA";

export class MarketDataError extends Error {
  constructor(
    readonly code: MarketDataErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "MarketDataError";
  }
}

const DECIMAL_RE = /^([+-])?(\d+)?(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/;
const MAX_EXPONENT = 64;

/**
 * Converts a decimal value (number or string, as JSON APIs return it) to a bigint scaled by 10^decimals,
 * WITHOUT going through floating point math. Extra digits are rounded half away from zero.
 * Returns null for anything that is not a finite decimal (NaN, Infinity, "", "1e999", objects...).
 */
export function decimalToScaled(value: unknown, decimals: number): bigint | null {
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > MAX_EXPONENT) return null;
  let text: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    text = String(value);
  } else if (typeof value === "string") {
    text = value.trim();
  } else {
    return null;
  }
  const match = DECIMAL_RE.exec(text);
  if (!match || (match[2] === undefined && match[3] === undefined)) return null;

  const [, sign, intPart = "", fracPart = "", expPart = "0"] = match;
  const exponent = Number(expPart);
  if (!Number.isSafeInteger(exponent) || Math.abs(exponent) > MAX_EXPONENT) return null;

  // digits * 10^(exponent - fracPart.length) * 10^decimals
  const digits = BigInt((intPart + fracPart).replace(/^0+(?=\d)/, "") || "0");
  const shift = exponent - fracPart.length + decimals;
  let scaled: bigint;
  if (shift >= 0) {
    scaled = digits * 10n ** BigInt(shift);
  } else {
    const divisor = 10n ** BigInt(-shift);
    scaled = digits / divisor;
    if ((digits % divisor) * 2n >= divisor) scaled += 1n;
  }
  return sign === "-" ? -scaled : scaled;
}

/**
 * Checks a snapshot the way analyze must before trusting it.
 * Returns the data issue code, or null when the snapshot is usable.
 */
export function marketSnapshotIssue(snapshot: MarketSnapshot | null, now: number): ReasonCode | null {
  if (!snapshot) return "MARKET_DATA_UNAVAILABLE";
  const { priceUsdX8, high24hUsdX8, low24hUsdX8, change24hBps, observedAtUnixSeconds } = snapshot;
  if (
    !Number.isSafeInteger(now) ||
    !Number.isSafeInteger(observedAtUnixSeconds) ||
    !Number.isSafeInteger(change24hBps) ||
    ![priceUsdX8, high24hUsdX8, low24hUsdX8].every(value => /^\d+$/.test(value))
  ) {
    return "INVALID_DATA";
  }
  const price = BigInt(priceUsdX8);
  const high = BigInt(high24hUsdX8);
  const low = BigInt(low24hUsdX8);
  if (price === 0n || low === 0n || high < low || observedAtUnixSeconds > now) return "INVALID_DATA";
  if (now - observedAtUnixSeconds > MAX_MARKET_DATA_AGE_S) return "STALE_MARKET_DATA";
  return null;
}

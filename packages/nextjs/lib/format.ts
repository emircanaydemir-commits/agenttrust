import { formatUnits } from "viem";
import { PRICE_X6_DECIMALS, PRICE_X8_DECIMALS, USDC_DECIMALS, WETH_DECIMALS } from "~~/lib/constants";

/**
 * Display formatting only. Never feed these strings back into price math or signing params:
 * the raw integer strings in AnalysisResult stay the source of truth (ARCHITECTURE.md 8.3).
 */

const groupThousands = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** Exact decimal string from a raw integer, cut (not rounded) to maxFraction digits, with thousands separators. */
export function formatDecimal(value: bigint, decimals: number, maxFraction: number): string {
  const negative = value < 0n;
  const [whole, fraction = ""] = formatUnits(negative ? -value : value, decimals).split(".");
  const cut = fraction.slice(0, maxFraction).replace(/0+$/, "");
  const text = `${groupThousands(whole)}${cut ? `.${cut}` : ""}`;
  if (text === "0" && value !== 0n) {
    return `${negative ? ">-" : "<"}0.${"0".repeat(Math.max(maxFraction - 1, 0))}1`;
  }
  return negative ? `-${text}` : text;
}

const toBigInt = (value: bigint | string) => (typeof value === "bigint" ? value : BigInt(value));

export const formatUsdcPerEth = (x6: bigint | string) =>
  `${formatDecimal(toBigInt(x6), PRICE_X6_DECIMALS, 2)} USDC/ETH`;
export const formatUsdPerEth = (x8: bigint | string) => `$${formatDecimal(toBigInt(x8), PRICE_X8_DECIMALS, 2)}`;
export const formatUsdc = (usdc6: bigint | string) => `${formatDecimal(toBigInt(usdc6), USDC_DECIMALS, 2)} USDC`;
export const formatWeth = (wei: bigint | string) => `${formatDecimal(toBigInt(wei), WETH_DECIMALS, 8)} WETH`;

/** 1136 -> "11.36%", 1000 -> "10%", -900 -> "-9%". */
export function formatBps(bps: number | string): string {
  const value = Number(bps);
  if (!Number.isFinite(value)) return String(bps);
  return `${(value / 100).toFixed(2).replace(/\.?0+$/, "")}%`;
}

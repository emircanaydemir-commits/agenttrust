import { BPS_DENOMINATOR, MAX_SLIPPAGE_BPS, MAX_TWAP_PREMIUM_BPS, QUOTE_TTL_S } from "~~/lib/constants";
import { formatBps, formatUsdcPerEth, formatWeth } from "~~/lib/format";
import { priceFloorMinOut, quotedUsdcPerEthX6, userApprovedMinOut } from "~~/lib/pricing/math";
import type { AgentResult, Quote, UserConditions } from "~~/lib/types";
import type { PoolTwap } from "~~/lib/uniswap/twap";

/**
 * Cost agent. Pure: no I/O.
 * twap: the pool's own average price (Uniswap v3 oracle).
 * - undefined: the check is not configured (local mock chain has no pool) and is skipped.
 * - null: it was requested but could not be read -> NO. An unchecked quote is never approved.
 * - a value: NO if the quote is more than MAX_TWAP_PREMIUM_BPS above the average.
 */
export function cost(
  quote: Quote | null,
  conditions: UserConditions,
  now: number,
  twap?: PoolTwap | null,
): AgentResult {
  const { amountInUsdc6, maxUsdcPerEthX6, maxSlippageBps } = conditions;
  const base = {
    agent: "cost" as const,
    vote: "NO" as const,
    metrics: { maxUsdcPerEthX6 },
    observedAtUnixSeconds: quote?.quotedAtUnixSeconds ?? now,
  };
  if (!quote) {
    return { ...base, reasonCode: "QUOTE_UNAVAILABLE", reasonFacts: ["No quote available"] };
  }
  if (now >= quote.quoteExpiresAtUnixSeconds) {
    return { ...base, reasonCode: "STALE_QUOTE", reasonFacts: ["Quote has expired"] };
  }
  if (
    !Number.isSafeInteger(now) ||
    !Number.isSafeInteger(quote.quotedAtUnixSeconds) ||
    !Number.isSafeInteger(quote.quoteExpiresAtUnixSeconds) ||
    quote.quotedAtUnixSeconds > now ||
    ![amountInUsdc6, maxUsdcPerEthX6, quote.quoteOutWethWei, quote.quotedUsdcPerEthX6, quote.amountInUsdc6].every(
      value => /^\d+$/.test(value),
    ) ||
    !Number.isInteger(maxSlippageBps) ||
    maxSlippageBps < 0 ||
    maxSlippageBps > MAX_SLIPPAGE_BPS
  ) {
    return { ...base, reasonCode: "INVALID_DATA", reasonFacts: ["Invalid quote or user conditions"] };
  }
  const amountIn = BigInt(amountInUsdc6);
  const maxPrice = BigInt(maxUsdcPerEthX6);
  const quoteOut = BigInt(quote.quoteOutWethWei);
  const quotedPrice = BigInt(quote.quotedUsdcPerEthX6);
  if (
    amountIn === 0n ||
    maxPrice === 0n ||
    quoteOut === 0n ||
    quotedPrice === 0n ||
    BigInt(quote.amountInUsdc6) !== amountIn
  ) {
    return { ...base, reasonCode: "INVALID_DATA", reasonFacts: ["Invalid quote amounts or price"] };
  }
  let priceFloor: bigint;
  let userApproved: bigint;
  try {
    if (quotedPrice !== quotedUsdcPerEthX6(amountIn, quoteOut)) {
      return { ...base, reasonCode: "INVALID_DATA", reasonFacts: ["Quoted price does not match the quoted output"] };
    }
    priceFloor = priceFloorMinOut(amountIn, maxPrice);
    userApproved = userApprovedMinOut(quoteOut, maxSlippageBps);
  } catch {
    return { ...base, reasonCode: "INVALID_DATA", reasonFacts: ["Quote amounts exceed supported price math limits"] };
  }
  const metrics: AgentResult["metrics"] = {
    maxUsdcPerEthX6,
    quotedUsdcPerEthX6: quote.quotedUsdcPerEthX6,
    quoteOutWethWei: quote.quoteOutWethWei,
    priceFloorMinOutWethWei: priceFloor.toString(),
    userApprovedMinOutWethWei: userApproved.toString(),
  };
  const reasonFacts = [
    `Quoted price: ${formatUsdcPerEth(quotedPrice)}. Price limit: ${formatUsdcPerEth(maxPrice)}.`,
    `Quoted output: ${formatWeth(quoteOut)}. Price-floor minimum: ${formatWeth(priceFloor)}.`,
  ];
  let acceptable = quotedPrice <= maxPrice && quoteOut >= priceFloor;

  if (twap !== undefined) {
    metrics.maxTwapPremiumBps = MAX_TWAP_PREMIUM_BPS;
    if (twap === null) {
      return {
        ...base,
        reasonCode: "QUOTE_UNAVAILABLE",
        metrics,
        reasonFacts: [
          ...reasonFacts,
          "Uniswap pool average price (TWAP) could not be read, so the quote was not checked.",
        ],
      };
    }
    if (
      !/^\d+$/.test(twap.twapUsdcPerEthX6) ||
      BigInt(twap.twapUsdcPerEthX6) === 0n ||
      !Number.isSafeInteger(twap.windowSeconds) ||
      twap.windowSeconds <= 0 ||
      !Number.isSafeInteger(twap.observedAtUnixSeconds) ||
      twap.observedAtUnixSeconds > now
    ) {
      return { ...base, reasonCode: "INVALID_DATA", metrics, reasonFacts: ["Invalid Uniswap pool average price"] };
    }
    if (now >= twap.observedAtUnixSeconds + QUOTE_TTL_S) {
      return { ...base, reasonCode: "STALE_QUOTE", metrics, reasonFacts: ["Uniswap pool average price is too old"] };
    }
    const average = BigInt(twap.twapUsdcPerEthX6);
    const denominator = BigInt(BPS_DENOMINATOR);
    // Signed: negative means the quote is cheaper than the average. Rounded toward zero, display only.
    const premiumBps = Number(((quotedPrice - average) * denominator) / average);
    // The vote uses exact integer math, not the rounded display value.
    const withinAverage = quotedPrice * denominator <= average * BigInt(BPS_DENOMINATOR + MAX_TWAP_PREMIUM_BPS);
    acceptable = acceptable && withinAverage;
    metrics.twapUsdcPerEthX6 = twap.twapUsdcPerEthX6;
    metrics.twapWindowSeconds = twap.windowSeconds;
    metrics.twapPremiumBps = premiumBps;
    const minutes = Math.round(twap.windowSeconds / 60);
    const position =
      premiumBps > 0
        ? `${formatBps(premiumBps)} above it`
        : premiumBps < 0
          ? `${formatBps(-premiumBps)} below it`
          : "level with it";
    reasonFacts.push(
      `Uniswap ${minutes}-minute average: ${formatUsdcPerEth(average)}. The quote is ${position}. Limit: ${formatBps(MAX_TWAP_PREMIUM_BPS)} above.`,
    );
  }

  return {
    ...base,
    vote: acceptable ? "YES" : "NO",
    reasonCode: acceptable ? "OK" : "COST_VETO",
    metrics,
    reasonFacts,
  };
}

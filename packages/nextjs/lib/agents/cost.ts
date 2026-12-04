import { MAX_SLIPPAGE_BPS } from "~~/lib/constants";
import { formatUsdcPerEth, formatWeth } from "~~/lib/format";
import { priceFloorMinOut, quotedUsdcPerEthX6, userApprovedMinOut } from "~~/lib/pricing/math";
import type { AgentResult, Quote, UserConditions } from "~~/lib/types";

export function cost(quote: Quote | null, conditions: UserConditions, now: number): AgentResult {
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
  const acceptable = quotedPrice <= maxPrice && quoteOut >= priceFloor;
  return {
    ...base,
    vote: acceptable ? "YES" : "NO",
    reasonCode: acceptable ? "OK" : "COST_VETO",
    metrics: {
      maxUsdcPerEthX6,
      quotedUsdcPerEthX6: quote.quotedUsdcPerEthX6,
      quoteOutWethWei: quote.quoteOutWethWei,
      priceFloorMinOutWethWei: priceFloor.toString(),
      userApprovedMinOutWethWei: userApproved.toString(),
    },
    reasonFacts: [
      `Quoted price: ${formatUsdcPerEth(quotedPrice)}. Price limit: ${formatUsdcPerEth(maxPrice)}.`,
      `Quoted output: ${formatWeth(quoteOut)}. Price-floor minimum: ${formatWeth(priceFloor)}.`,
    ],
  };
}

import type { AgentResult, Quote, UserConditions } from "~~/lib/types";

// Use the shared pricing helper once T07 provides it.
function ceilDiv(numerator: bigint, denominator: bigint): bigint {
  return (numerator + denominator - 1n) / denominator;
}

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
    ![amountInUsdc6, maxUsdcPerEthX6, quote.quoteOutWethWei, quote.quotedUsdcPerEthX6, quote.amountInUsdc6]
      .every(value => /^\d+$/.test(value)) ||
    !Number.isInteger(maxSlippageBps) ||
    maxSlippageBps < 0 ||
    maxSlippageBps > 500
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
  const priceFloor = ceilDiv(amountIn * 10n ** 18n, maxPrice);
  const userApproved = ceilDiv(quoteOut * BigInt(10_000 - maxSlippageBps), 10_000n);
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
      `Quoted price: ${quotedPrice} X6. Price limit: ${maxPrice} X6.`,
      `Quoted output: ${quoteOut} wei. Price-floor minimum: ${priceFloor} wei.`,
    ],
  };
}

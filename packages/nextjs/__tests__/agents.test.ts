import { cost } from "../lib/agents/cost";
import { market } from "../lib/agents/market";
import { risk } from "../lib/agents/risk";
import { describe, expect, it } from "vitest";
import { BPS_DENOMINATOR, MAX_TWAP_PREMIUM_BPS } from "~~/lib/constants";
import { quotedUsdcPerEthX6 } from "~~/lib/pricing/math";
import type { MarketSnapshot, Quote, UserConditions } from "~~/lib/types";
import { type PoolTwap, tickToUsdcPerEthX6 } from "~~/lib/uniswap/twap";

const now = 1_800_000_000;
const snapshot: MarketSnapshot = {
  source: "test",
  priceUsdX8: "10000",
  change24hBps: 0,
  high24hUsdX8: "10000",
  low24hUsdX8: "10000",
  observedAtUnixSeconds: now - 600,
  receivedAtUnixSeconds: now,
};
const conditions: UserConditions = {
  amountInUsdc6: "20000000",
  maxUsdcPerEthX6: "3000000000",
  riskProfile: "low",
  maxSlippageBps: 100,
};
const quote: Quote = {
  quoteId: "test",
  chainId: 31337,
  tokenIn: "0x01",
  tokenOut: "0x02",
  poolFee: 500,
  amountInUsdc6: "20000000",
  quoteOutWethWei: "6666666666666667",
  quotedUsdcPerEthX6: "3000000000",
  quotedAtUnixSeconds: now - 1,
  quoteExpiresAtUnixSeconds: now + 89,
};

describe("market", () => {
  it.each([
    [-501, "NO"],
    [-500, "YES"],
    [0, "YES"],
    [500, "YES"],
    [501, "NO"],
  ] as const)("votes for a 24h change of %i BPS", (change24hBps, vote) =>
    expect(market({ ...snapshot, change24hBps }, now).vote).toBe(vote),
  );
  it("abstains on stale or missing data", () => {
    expect(market(snapshot, now + 1)).toMatchObject({ vote: "ABSTAIN", reasonCode: "STALE_MARKET_DATA" });
    expect(market(null, now)).toMatchObject({ vote: "ABSTAIN", reasonCode: "MARKET_DATA_UNAVAILABLE" });
  });
});

describe("risk", () => {
  it.each([
    ["low", 500],
    ["medium", 1000],
    ["high", 2000],
  ] as const)("checks the inclusive %s threshold", (profile, limit) => {
    for (const [offset, vote] of [
      [-1, "YES"],
      [0, "YES"],
      [1, "NO"],
    ] as const) {
      const high24hUsdX8 = String(10_000 + limit + offset);
      expect(risk({ ...snapshot, high24hUsdX8 }, profile, now)).toMatchObject({
        vote,
        metrics: { limitBps: limit, range24hBps: String(limit + offset) },
      });
    }
  });
  it.each([
    ["0", "10000"],
    ["-1", "10000"],
    ["10000", "9999"],
    ["invalid", "10000"],
  ])("rejects invalid prices %s and %s", (low24hUsdX8, high24hUsdX8) => {
    expect(risk({ ...snapshot, low24hUsdX8, high24hUsdX8 }, "low", now)).toMatchObject({
      vote: "NO",
      reasonCode: "INVALID_DATA",
    });
  });
  it("vetoes stale or missing data", () => {
    expect(risk(snapshot, "low", now + 1)).toMatchObject({ vote: "NO", reasonCode: "STALE_MARKET_DATA" });
    expect(risk(null, "low", now).vote).toBe("NO");
  });
});

describe("cost", () => {
  it("accepts a quote at the price and output boundaries", () => {
    expect(cost(quote, conditions, now)).toMatchObject({
      vote: "YES",
      metrics: {
        priceFloorMinOutWethWei: "6666666666666667",
        userApprovedMinOutWethWei: "6600000000000001",
      },
    });
  });
  it("vetoes an expired or missing quote", () => {
    expect(cost(quote, conditions, quote.quoteExpiresAtUnixSeconds)).toMatchObject({
      vote: "NO",
      reasonCode: "STALE_QUOTE",
    });
    expect(cost(null, conditions, now)).toMatchObject({ vote: "NO", reasonCode: "QUOTE_UNAVAILABLE" });
  });
  it("vetoes an ask above the price limit", () => {
    expect(cost({ ...quote, quotedUsdcPerEthX6: "3000000001" }, conditions, now).vote).toBe("NO");
  });
  it("vetoes an output one wei below the floor", () => {
    const belowFloor = { ...quote, quoteOutWethWei: "6666666666666666", quotedUsdcPerEthX6: "3000000001" };
    expect(cost(belowFloor, conditions, now)).toMatchObject({ vote: "NO", reasonCode: "COST_VETO" });
  });
  it("rejects a quoted price inconsistent with the quoted output", () => {
    const inconsistent = { ...quote, quotedUsdcPerEthX6: "2999999999" };
    expect(cost(inconsistent, conditions, now)).toMatchObject({ vote: "NO", reasonCode: "INVALID_DATA" });
  });
  it("rejects a zero price limit or mismatched input amount", () => {
    expect(cost(quote, { ...conditions, maxUsdcPerEthX6: "0" }, now).reasonCode).toBe("INVALID_DATA");
    expect(cost({ ...quote, amountInUsdc6: "1" }, conditions, now).reasonCode).toBe("INVALID_DATA");
  });
});

describe("cost with the Uniswap pool average (TWAP)", () => {
  const twap: PoolTwap = {
    pool: "0x03",
    windowSeconds: 1800,
    averageTick: 0,
    twapUsdcPerEthX6: "3000000000",
    observedAtUnixSeconds: now - 1,
  };
  const withAverage = (twapUsdcPerEthX6: string) => cost(quote, conditions, now, { ...twap, twapUsdcPerEthX6 });

  it("keeps the old result when the check is not configured", () => {
    const result = cost(quote, conditions, now);
    expect(result.vote).toBe("YES");
    expect(result.reasonFacts).toHaveLength(2);
    expect(result.metrics).not.toHaveProperty("twapUsdcPerEthX6");
  });
  it("approves a quote level with the average and reports the numbers", () => {
    expect(withAverage("3000000000")).toMatchObject({
      vote: "YES",
      reasonCode: "OK",
      metrics: { twapUsdcPerEthX6: "3000000000", twapWindowSeconds: 1800, twapPremiumBps: 0, maxTwapPremiumBps: 200 },
    });
    expect(withAverage("3000000000").reasonFacts[2]).toBe(
      "Uniswap 30-minute average: 3,000 USDC/ETH. The quote is level with it. Limit: 2% above.",
    );
  });
  it("approves a quote below the average", () => {
    const result = withAverage("3300000000");
    expect(result.vote).toBe("YES");
    expect(result.metrics.twapPremiumBps).toBe(-909);
    expect(result.reasonFacts[2]).toContain("9.09% below it");
  });
  it("approves exactly at the 2% limit and vetoes just above it", () => {
    // 3,000,000,000 * 10,000 <= average * 10,200  <=>  average >= 2,941,176,470.59
    expect(withAverage("2941176471")).toMatchObject({ vote: "YES", reasonCode: "OK" });
    expect(withAverage("2941176470")).toMatchObject({ vote: "NO", reasonCode: "COST_VETO" });
  });
  it("vetoes a quote far above the average even when it is under the user's price limit", () => {
    const result = withAverage("2500000000");
    expect(result).toMatchObject({ vote: "NO", reasonCode: "COST_VETO", metrics: { twapPremiumBps: 2000 } });
    expect(result.reasonFacts[2]).toContain("20% above it");
  });
  it("still vetoes on the price limit when the average check passes", () => {
    const expensive = { ...quote, quoteOutWethWei: "6666666666666666", quotedUsdcPerEthX6: "3000000001" };
    expect(cost(expensive, conditions, now, twap)).toMatchObject({ vote: "NO", reasonCode: "COST_VETO" });
  });
  it("votes NO when the average could not be read", () => {
    const result = cost(quote, conditions, now, null);
    expect(result).toMatchObject({ vote: "NO", reasonCode: "QUOTE_UNAVAILABLE" });
    expect(result.reasonFacts[2]).toContain("could not be read");
  });
  it("votes NO on an invalid, future or stale average", () => {
    expect(withAverage("0")).toMatchObject({ vote: "NO", reasonCode: "INVALID_DATA" });
    expect(withAverage("abc")).toMatchObject({ vote: "NO", reasonCode: "INVALID_DATA" });
    expect(cost(quote, conditions, now, { ...twap, observedAtUnixSeconds: now + 1 })).toMatchObject({
      vote: "NO",
      reasonCode: "INVALID_DATA",
    });
    expect(cost(quote, conditions, now, { ...twap, observedAtUnixSeconds: now - 90 })).toMatchObject({
      vote: "NO",
      reasonCode: "STALE_QUOTE",
    });
  });
  it("decides the exact 200 bps boundary against a tick-converted average (bigint end to end)", () => {
    // Average from the Sepolia pool tick, converted with the integer TickMath port.
    const average = tickToUsdcPerEthX6(168731, true);
    const amountIn = 1_000_000_000n; // 1,000 USDC
    const limitPrice = (average * BigInt(BPS_DENOMINATOR + MAX_TWAP_PREMIUM_BPS)) / BigInt(BPS_DENOMINATOR);
    const outAtLimit = (amountIn * 10n ** 18n) / limitPrice;
    const wide = { ...conditions, amountInUsdc6: amountIn.toString(), maxUsdcPerEthX6: (average * 2n).toString() };
    const votes = new Set<string>();
    // Walk the quoted output across the boundary; every vote must equal the exact integer rule.
    for (let step = -2_000_000n; step <= 2_000_000n; step += 250_000n) {
      const quoteOut = outAtLimit + step;
      const price = quotedUsdcPerEthX6(amountIn, quoteOut);
      const candidate: Quote = {
        ...quote,
        amountInUsdc6: amountIn.toString(),
        quoteOutWethWei: quoteOut.toString(),
        quotedUsdcPerEthX6: price.toString(),
      };
      const expected =
        price * BigInt(BPS_DENOMINATOR) <= average * BigInt(BPS_DENOMINATOR + MAX_TWAP_PREMIUM_BPS) ? "YES" : "NO";
      const result = cost(candidate, wide, now, { ...twap, twapUsdcPerEthX6: average.toString() });
      expect(result.vote).toBe(expected);
      votes.add(result.vote);
    }
    expect(votes).toEqual(new Set(["YES", "NO"]));
  });
  it("does not run the average check on a missing quote", () => {
    expect(cost(null, conditions, now, twap)).toMatchObject({ vote: "NO", reasonCode: "QUOTE_UNAVAILABLE" });
  });
});

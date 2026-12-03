import { cost } from "../lib/agents/cost";
import { market } from "../lib/agents/market";
import { risk } from "../lib/agents/risk";
import { describe, expect, it } from "vitest";
import type { MarketSnapshot, Quote, UserConditions } from "~~/lib/types";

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

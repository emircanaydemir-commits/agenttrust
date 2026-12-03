import { describe, expect, it } from "vitest";
import { market } from "../lib/agents/market";
import { risk } from "../lib/agents/risk";
import type { MarketSnapshot } from "~~/lib/types";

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
describe("market", () => {
  it.each([[-501, "NO"], [-500, "YES"], [0, "YES"], [500, "YES"], [501, "NO"]] as const)(
    "votes for a 24h change of %i BPS",
    (change24hBps, vote) => expect(market({ ...snapshot, change24hBps }, now).vote).toBe(vote),
  );
  it("abstains on stale or missing data", () => {
    expect(market(snapshot, now + 1)).toMatchObject({ vote: "ABSTAIN", reasonCode: "STALE_MARKET_DATA" });
    expect(market(null, now)).toMatchObject({ vote: "ABSTAIN", reasonCode: "MARKET_DATA_UNAVAILABLE" });
  });
});

describe("risk", () => {
  it.each([["low", 500], ["medium", 1000], ["high", 2000]] as const)(
    "checks the inclusive %s threshold",
    (profile, limit) => {
      for (const [offset, vote] of [[-1, "YES"], [0, "YES"], [1, "NO"]] as const) {
        const high24hUsdX8 = String(10_000 + limit + offset);
        expect(risk({ ...snapshot, high24hUsdX8 }, profile, now)).toMatchObject({
          vote,
          metrics: { limitBps: limit, range24hBps: String(limit + offset) },
        });
      }
    },
  );
  it.each([["0", "10000"], ["-1", "10000"], ["10000", "9999"], ["invalid", "10000"]])(
    "rejects invalid prices %s and %s",
    (low24hUsdX8, high24hUsdX8) => {
      expect(risk({ ...snapshot, low24hUsdX8, high24hUsdX8 }, "low", now)).toMatchObject({
        vote: "NO", reasonCode: "INVALID_DATA",
      });
    },
  );
  it("vetoes stale or missing data", () => {
    expect(risk(snapshot, "low", now + 1)).toMatchObject({ vote: "NO", reasonCode: "STALE_MARKET_DATA" });
    expect(risk(null, "low", now).vote).toBe("NO");
  });
});

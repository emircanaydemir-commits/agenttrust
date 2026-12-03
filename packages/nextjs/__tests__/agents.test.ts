import { describe, expect, it } from "vitest";
import { market } from "../lib/agents/market";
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

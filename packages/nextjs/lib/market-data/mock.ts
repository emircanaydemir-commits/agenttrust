import type { MarketDataProvider } from "./provider";
import { nowUnixSeconds } from "~~/lib/time";
import type { MarketSnapshot } from "~~/lib/types";

/**
 * Development-only market data. source is always "mock" so it can never be shown as real data.
 * Default: ETH = 1,600 USD, +1.20% in 24h, range 1,560..1,640 (≈ 513 BPS).
 */
export function mockMarketSnapshot(now: number, overrides: Partial<MarketSnapshot> = {}): MarketSnapshot {
  return {
    source: "mock",
    priceUsdX8: "160000000000",
    change24hBps: 120,
    high24hUsdX8: "164000000000",
    low24hUsdX8: "156000000000",
    observedAtUnixSeconds: now,
    receivedAtUnixSeconds: now,
    ...overrides,
  };
}

export function createMockMarketDataProvider(
  overrides: Partial<MarketSnapshot> = {},
  now: () => number = nowUnixSeconds,
): MarketDataProvider {
  return {
    async getSnapshot() {
      return mockMarketSnapshot(now(), { ...overrides, source: "mock" });
    },
  };
}

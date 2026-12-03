import { createCoinGeckoProvider } from "./coingecko";
import { createMockMarketDataProvider } from "./mock";
import type { MarketDataProvider } from "./provider";
import { getServerEnv } from "~~/lib/env";

export * from "./provider";
export { COINGECKO_ATTRIBUTION } from "./coingecko";

let provider: MarketDataProvider | null = null;

/** Server side only (reads server env). Singleton so the 30 s cache is shared between requests. USE_MOCKS=true -> mock data. */
export function getMarketDataProvider(): MarketDataProvider {
  if (provider) return provider;
  const env = getServerEnv();
  provider = env.USE_MOCKS
    ? createMockMarketDataProvider()
    : createCoinGeckoProvider({ apiKey: env.COINGECKO_API_KEY || undefined });
  return provider;
}

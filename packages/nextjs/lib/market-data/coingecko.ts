import { MarketDataError, type MarketDataProvider, decimalToScaled } from "./provider";
import { z } from "zod";
import { MARKET_ASSET_ID, MARKET_VS_CURRENCY, PRICE_X8_DECIMALS } from "~~/lib/constants";
import { isoToUnixSeconds, nowUnixSeconds } from "~~/lib/time";
import type { MarketSnapshot } from "~~/lib/types";

/**
 * CoinGecko market data (ARCHITECTURE.md 7.2), server side only.
 * GET /api/v3/coins/markets?vs_currency=usd&ids=ethereum
 * Works without a key; with COINGECKO_API_KEY (Demo plan) the key goes in the x-cg-demo-api-key header.
 * The UI must show COINGECKO_ATTRIBUTION next to this data (CoinGecko attribution requirement).
 */

export const COINGECKO_BASE_URL = "https://api.coingecko.com/api/v3";
export const COINGECKO_CACHE_TTL_S = 30;
export const COINGECKO_TIMEOUT_MS = 5_000;
export const COINGECKO_ATTRIBUTION = {
  text: "Data provided by CoinGecko",
  url: "https://www.coingecko.com/",
} as const;

const numeric = z.union([z.number(), z.string()]);
const marketRowSchema = z.object({
  id: z.string(),
  current_price: numeric,
  high_24h: numeric,
  low_24h: numeric,
  price_change_percentage_24h: numeric,
  last_updated: z.string(),
});
const marketsResponseSchema = z.array(z.unknown());

export interface CoinGeckoOptions {
  apiKey?: string;
  baseUrl?: string;
  cacheTtlS?: number;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  now?: () => number;
}

/** Parses one /coins/markets row into a MarketSnapshot. Throws MarketDataError("INVALID_DATA"). */
export function parseCoinGeckoMarket(body: unknown, receivedAtUnixSeconds: number): MarketSnapshot {
  const rows = marketsResponseSchema.safeParse(body);
  if (!rows.success) throw new MarketDataError("INVALID_DATA", "CoinGecko response is not an array");
  const raw = rows.data.find(row => (row as { id?: unknown } | null)?.id === MARKET_ASSET_ID);
  if (raw === undefined) throw new MarketDataError("MARKET_DATA_UNAVAILABLE", "CoinGecko response has no ETH row");

  const row = marketRowSchema.safeParse(raw);
  if (!row.success) throw new MarketDataError("INVALID_DATA", "CoinGecko ETH row is missing fields");

  const price = decimalToScaled(row.data.current_price, PRICE_X8_DECIMALS);
  const high = decimalToScaled(row.data.high_24h, PRICE_X8_DECIMALS);
  const low = decimalToScaled(row.data.low_24h, PRICE_X8_DECIMALS);
  // percent with 2 decimals == basis points (1.23% -> 123 BPS)
  const changeBps = decimalToScaled(row.data.price_change_percentage_24h, 2);
  const observedAt = isoToUnixSeconds(row.data.last_updated);

  if (price === null || high === null || low === null || changeBps === null || observedAt === null) {
    throw new MarketDataError("INVALID_DATA", "CoinGecko ETH row has invalid numbers or time");
  }
  if (price <= 0n || low <= 0n || high < low || changeBps > 1_000_000n || changeBps < -10_000n) {
    throw new MarketDataError("INVALID_DATA", "CoinGecko ETH row is out of range");
  }

  return {
    source: "coingecko",
    priceUsdX8: price.toString(),
    change24hBps: Number(changeBps),
    high24hUsdX8: high.toString(),
    low24hUsdX8: low.toString(),
    observedAtUnixSeconds: observedAt,
    receivedAtUnixSeconds,
  };
}

export function createCoinGeckoProvider(options: CoinGeckoOptions = {}): MarketDataProvider {
  const {
    apiKey,
    baseUrl = COINGECKO_BASE_URL,
    cacheTtlS = COINGECKO_CACHE_TTL_S,
    timeoutMs = COINGECKO_TIMEOUT_MS,
    fetchImpl = fetch,
    now = nowUnixSeconds,
  } = options;

  let cache: MarketSnapshot | null = null;
  let inFlight: Promise<MarketSnapshot> | null = null;

  async function load(): Promise<MarketSnapshot> {
    const url = new URL(`${baseUrl}/coins/markets`);
    url.searchParams.set("vs_currency", MARKET_VS_CURRENCY);
    url.searchParams.set("ids", MARKET_ASSET_ID);

    const headers: Record<string, string> = { accept: "application/json" };
    if (apiKey) headers["x-cg-demo-api-key"] = apiKey;

    let response: Response;
    try {
      response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
    } catch {
      throw new MarketDataError("MARKET_DATA_UNAVAILABLE", "CoinGecko request failed or timed out");
    }
    if (!response.ok) {
      throw new MarketDataError("MARKET_DATA_UNAVAILABLE", `CoinGecko responded with HTTP ${response.status}`);
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new MarketDataError("INVALID_DATA", "CoinGecko response is not JSON");
    }
    return parseCoinGeckoMarket(body, now());
  }

  return {
    async getSnapshot() {
      if (cache && now() - cache.receivedAtUnixSeconds < cacheTtlS) return cache;
      // One request at a time: parallel analyses share the same fetch. Errors are never cached.
      inFlight ??= load()
        .then(snapshot => (cache = snapshot))
        .finally(() => {
          inFlight = null;
        });
      return inFlight;
    },
  };
}

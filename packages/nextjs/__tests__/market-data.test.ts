import { describe, expect, it, vi } from "vitest";
import { market } from "~~/lib/agents/market";
import { risk } from "~~/lib/agents/risk";
import { createCoinGeckoProvider, parseCoinGeckoMarket } from "~~/lib/market-data/coingecko";
import { createMockMarketDataProvider, mockMarketSnapshot } from "~~/lib/market-data/mock";
import { MarketDataError, decimalToScaled, marketSnapshotIssue } from "~~/lib/market-data/provider";

const NOW = 1_796_320_000;
const ISO_NOW = new Date(NOW * 1000).toISOString();

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: "ethereum",
    symbol: "eth",
    current_price: 1596.2,
    high_24h: 1680.55,
    low_24h: 1560.01,
    price_change_percentage_24h: -4.17,
    last_updated: ISO_NOW,
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("decimalToScaled", () => {
  it.each([
    [1596.2, 8, 159620000000n],
    ["1596.20000000", 8, 159620000000n],
    [-4.17, 2, -417n],
    [0.004, 2, 0n],
    [0.005, 2, 1n],
    [-0.005, 2, -1n],
    [1e-7, 8, 10n],
    ["12.345678905", 8, 1234567891n],
    ["3", 0, 3n],
    [".5", 0, 1n],
  ] as const)("%s with %i decimals -> %s", (value, decimals, expected) => {
    expect(decimalToScaled(value, decimals)).toBe(expected);
  });

  it.each([NaN, Infinity, "", ".", "abc", "1.2.3", "1e999", null, undefined, {}, [1]])("rejects %s", value => {
    expect(decimalToScaled(value, 8)).toBeNull();
  });

  it("does not lose precision like floating point math would", () => {
    expect(decimalToScaled("0.1", 18)).toBe(100000000000000000n);
    expect(decimalToScaled(0.1 + 0.2, 8)).toBe(30000000n);
  });
});

describe("parseCoinGeckoMarket", () => {
  it("parses a real-shaped /coins/markets response", () => {
    expect(parseCoinGeckoMarket([row()], NOW + 5)).toEqual({
      source: "coingecko",
      priceUsdX8: "159620000000",
      change24hBps: -417,
      high24hUsdX8: "168055000000",
      low24hUsdX8: "156001000000",
      observedAtUnixSeconds: NOW,
      receivedAtUnixSeconds: NOW + 5,
    });
  });

  it("feeds the agents with the right numbers", () => {
    const snapshot = parseCoinGeckoMarket([row()], NOW);
    expect(market(snapshot, NOW).vote).toBe("YES"); // -417 BPS is inside ±500
    const ranged = risk(snapshot, "medium", NOW);
    expect(ranged.metrics.range24hBps).toBe("773"); // ceil((1680.55 - 1560.01) / 1560.01 * 10000)
    expect(ranged.vote).toBe("YES");
    expect(risk(snapshot, "low", NOW).vote).toBe("NO");
  });

  it.each([
    ["not an array", { id: "ethereum" }, "INVALID_DATA"],
    ["empty array", [], "MARKET_DATA_UNAVAILABLE"],
    ["other coin only", [row({ id: "bitcoin" })], "MARKET_DATA_UNAVAILABLE"],
    ["null price", [row({ current_price: null })], "INVALID_DATA"],
    ["zero price", [row({ current_price: 0 })], "INVALID_DATA"],
    ["negative low", [row({ low_24h: -1 })], "INVALID_DATA"],
    ["high below low", [row({ high_24h: 1500, low_24h: 1600 })], "INVALID_DATA"],
    ["bad timestamp", [row({ last_updated: "yesterday" })], "INVALID_DATA"],
    ["missing change", [row({ price_change_percentage_24h: undefined })], "INVALID_DATA"],
    ["absurd change", [row({ price_change_percentage_24h: -150 })], "INVALID_DATA"],
  ])("%s -> %s", (_label, body, code) => {
    expect(() => parseCoinGeckoMarket(body, NOW)).toThrow(expect.objectContaining({ code }));
  });
});

describe("createCoinGeckoProvider", () => {
  it("calls /coins/markets for ETH in USD, keyless by default", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse([row()]));
    const provider = createCoinGeckoProvider({ fetchImpl: fetchImpl as typeof fetch, now: () => NOW });
    await provider.getSnapshot();

    const [url, init] = fetchImpl.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.toString()).toBe("https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=ethereum");
    expect(init.headers).not.toHaveProperty("x-cg-demo-api-key");
  });

  it("sends the demo key only as a header, never in the URL", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse([row()]));
    const provider = createCoinGeckoProvider({
      apiKey: "test-key",
      fetchImpl: fetchImpl as typeof fetch,
      now: () => NOW,
    });
    await provider.getSnapshot();
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.toString()).not.toContain("test-key");
    expect(init.headers).toMatchObject({ "x-cg-demo-api-key": "test-key" });
  });

  it("caches for 30 seconds, then refetches", async () => {
    let now = NOW;
    const fetchImpl = vi.fn(async () => jsonResponse([row()]));
    const provider = createCoinGeckoProvider({ fetchImpl: fetchImpl as typeof fetch, now: () => now });

    await provider.getSnapshot();
    now += 29;
    await provider.getSnapshot();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    now += 1;
    await provider.getSnapshot();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("shares one request between parallel callers", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse([row()]));
    const provider = createCoinGeckoProvider({ fetchImpl: fetchImpl as typeof fetch, now: () => NOW });
    const [a, b] = await Promise.all([provider.getSnapshot(), provider.getSnapshot()]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
  });

  it("does not cache errors", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: "rate limited" }, 429))
      .mockResolvedValueOnce(jsonResponse([row()]));
    const provider = createCoinGeckoProvider({ fetchImpl: fetchImpl as typeof fetch, now: () => NOW });
    await expect(provider.getSnapshot()).rejects.toMatchObject({ code: "MARKET_DATA_UNAVAILABLE" });
    await expect(provider.getSnapshot()).resolves.toMatchObject({ source: "coingecko" });
  });

  it.each([
    ["network error", () => Promise.reject(new TypeError("fetch failed")), "MARKET_DATA_UNAVAILABLE"],
    ["HTTP 500", () => Promise.resolve(jsonResponse({}, 500)), "MARKET_DATA_UNAVAILABLE"],
    ["non-JSON body", () => Promise.resolve(new Response("<html>")), "INVALID_DATA"],
  ])("%s -> MarketDataError %s", async (_label, impl, code) => {
    const provider = createCoinGeckoProvider({ fetchImpl: vi.fn(impl) as typeof fetch, now: () => NOW });
    const error = await provider.getSnapshot().catch(e => e);
    expect(error).toBeInstanceOf(MarketDataError);
    expect(error.code).toBe(code);
  });
});

describe("marketSnapshotIssue (stale and invalid data)", () => {
  const fresh = mockMarketSnapshot(NOW);

  it("accepts fresh data, including exactly 600 seconds old", () => {
    expect(marketSnapshotIssue(fresh, NOW)).toBeNull();
    expect(marketSnapshotIssue(fresh, NOW + 600)).toBeNull();
  });

  it("flags data older than 600 seconds as stale", () => {
    expect(marketSnapshotIssue(fresh, NOW + 601)).toBe("STALE_MARKET_DATA");
  });

  it("flags missing and invalid data", () => {
    expect(marketSnapshotIssue(null, NOW)).toBe("MARKET_DATA_UNAVAILABLE");
    expect(marketSnapshotIssue({ ...fresh, observedAtUnixSeconds: NOW + 1 }, NOW)).toBe("INVALID_DATA");
    expect(marketSnapshotIssue({ ...fresh, priceUsdX8: "0" }, NOW)).toBe("INVALID_DATA");
    expect(marketSnapshotIssue({ ...fresh, low24hUsdX8: "-1" }, NOW)).toBe("INVALID_DATA");
    expect(marketSnapshotIssue({ ...fresh, high24hUsdX8: "1", low24hUsdX8: "2" }, NOW)).toBe("INVALID_DATA");
    expect(marketSnapshotIssue({ ...fresh, change24hBps: 1.5 }, NOW)).toBe("INVALID_DATA");
  });
});

describe("mock provider", () => {
  it("is always labelled as mock data and is fresh", async () => {
    const snapshot = await createMockMarketDataProvider({ source: "coingecko" }, () => NOW).getSnapshot();
    expect(snapshot.source).toBe("mock");
    expect(marketSnapshotIssue(snapshot, NOW)).toBeNull();
  });
});

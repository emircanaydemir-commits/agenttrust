import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getUniswapConfig } from "~~/lib/uniswap/config";

// Route-level regression (PR #23 review): a known quote provider setup failure must give
// 200 NO_TRADE with a data issue, not 500. Genuine internal faults stay 500.

const SEPOLIA = 11155111;
const config = getUniswapConfig(SEPOLIA)!;

// Market data from the mock provider: no network in tests.
vi.mock("~~/lib/market-data", async () => {
  const { createMockMarketDataProvider } = await import("~~/lib/market-data/mock");
  return { getMarketDataProvider: () => createMockMarketDataProvider() };
});

const liveEnv = {
  USE_MOCKS: "false",
  NEXT_PUBLIC_CHAIN_ID: String(SEPOLIA),
  RPC_URL: "http://127.0.0.1:1",
  USDC_ADDRESS: config.usdc,
  WETH_ADDRESS: config.weth,
  POOL_FEE: String(config.poolFee),
  QUOTER_V2_ADDRESS: config.quoterV2,
  SWAP_ROUTER_ADDRESS: config.swapRouter02,
};

const body = {
  conditions: {
    amountInUsdc6: "5000000",
    maxUsdcPerEthX6: "60000000000",
    riskProfile: "high",
    maxSlippageBps: 100,
  },
  userAddress: "0x1CBA7da7EF26fA520D78f769241A884D9a90666a",
  chainId: SEPOLIA,
};

async function post(env: Record<string, string>) {
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  const { POST } = await import("~~/app/api/analyze/route");
  return POST(new Request("http://localhost/api/analyze", { method: "POST", body: JSON.stringify(body) }));
}

describe("POST /api/analyze: quote provider setup failures", () => {
  beforeEach(() => {
    // Fresh modules: env and providers are cached singletons.
    vi.resetModules();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each([
    ["POOL_FEE", "3000"],
    ["QUOTER_V2_ADDRESS", "0x0000000000000000000000000000000000000001"],
    ["USDC_ADDRESS", "0x0000000000000000000000000000000000000002"],
  ])("mismatched %s -> 200 NO_TRADE with QUOTE_UNAVAILABLE", async (key, value) => {
    const res = await post({ ...liveEnv, [key]: value });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.decision.decision).toBe("NO_TRADE");
    expect(json.decision.reasonCodes).toContain("QUOTE_UNAVAILABLE");
    expect(json.buyParams).toBeNull();
    expect(json.quote).toBeNull();
  });

  it("does not leak env values in the response", async () => {
    const res = await post({ ...liveEnv, POOL_FEE: "3000" });
    const text = await res.text();
    expect(text).not.toContain("127.0.0.1");
  });

  it("a genuine internal fault is still 500", async () => {
    const res = await post({ ...liveEnv, RPC_URL: "not-a-url" });

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "INTERNAL_ERROR" });
  });
});

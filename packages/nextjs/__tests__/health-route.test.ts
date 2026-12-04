import { afterEach, describe, expect, it } from "vitest";
import { GET } from "~~/app/api/health/route";

const ENV_KEYS = [
  "USE_MOCKS",
  "NEXT_PUBLIC_CHAIN_ID",
  "RPC_URL",
  "USDC_ADDRESS",
  "WETH_ADDRESS",
  "POOL_FEE",
  "QUOTER_V2_ADDRESS",
  "SWAP_ROUTER_ADDRESS",
  "MARKET_DATA_PROVIDER",
  "COINGECKO_API_KEY",
  "LLM_ENABLED",
  "ANTHROPIC_API_KEY",
  "LLM_MODEL",
  "AGENT_PRIVATE_KEY",
  "POLL_INTERVAL_S",
  "COOLDOWN_S",
] as const;

const ADDR = "0x1111111111111111111111111111111111111111";

const savedEnv = new Map<string, string | undefined>(ENV_KEYS.map(k => [k, process.env[k]]));

function setEnv(values: Partial<Record<(typeof ENV_KEYS)[number], string>>) {
  for (const key of ENV_KEYS) {
    delete process.env[key];
  }
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) process.env[key] = value;
  }
}

afterEach(() => {
  for (const key of ENV_KEYS) {
    const prev = savedEnv.get(key);
    if (prev === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = prev;
    }
  }
});

describe("GET /api/health", () => {
  it("returns 500 with only missing env variable names when required config is absent", async () => {
    setEnv({
      USE_MOCKS: "false",
      NEXT_PUBLIC_CHAIN_ID: "11155111",
      USDC_ADDRESS: ADDR,
      WETH_ADDRESS: ADDR,
      POOL_FEE: "500",
      SWAP_ROUTER_ADDRESS: ADDR,
      // RPC_URL and QUOTER_V2_ADDRESS intentionally omitted
    });

    const response = await GET();
    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("no-store");

    const text = await response.text();
    const body = JSON.parse(text) as { ok: boolean; error: string; invalid: string[] };
    expect(body).toEqual({
      ok: false,
      error: "INVALID_CONFIG",
      invalid: ["RPC_URL", "QUOTER_V2_ADDRESS"],
    });
    expect(text).not.toContain(ADDR);
    expect(text).not.toContain("11155111");
  });

  it("never leaks invalid URLs, keys, or other env values in 500 responses", async () => {
    const badRpc = "not-a-url-secret-rpc-token-99999";
    const badKey = "0x" + "ab".repeat(31) + "zz";
    const apiKey = "sk-ant-do-not-leak-secret-key";

    setEnv({
      USE_MOCKS: "true",
      RPC_URL: badRpc,
      AGENT_PRIVATE_KEY: badKey,
      ANTHROPIC_API_KEY: apiKey,
    });

    const response = await GET();
    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("no-store");

    const text = await response.text();
    const body = JSON.parse(text) as { ok: boolean; error: string; invalid: string[] };
    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_CONFIG");
    expect(body.invalid).toEqual(["RPC_URL", "AGENT_PRIVATE_KEY"]);
    expect(text).not.toContain(badRpc);
    expect(text).not.toContain(badKey);
    expect(text).not.toContain(apiKey);
  });

  it("returns 200 summary without secrets in mock and live modes", async () => {
    setEnv({ USE_MOCKS: "true" });
    const mockRes = await GET();
    expect(mockRes.status).toBe(200);
    expect(mockRes.headers.get("cache-control")).toBe("no-store");
    const mockBody = (await mockRes.json()) as { ok: boolean; useMocks: boolean; chainId: number };
    expect(mockBody.ok).toBe(true);
    expect(mockBody.useMocks).toBe(true);
    expect(mockBody.chainId).toBe(31337);

    const secretRpc = "https://eth-sepolia.g.alchemy.com/v2/super-secret-rpc-key";
    const secretApiKey = "sk-ant-live-secret-key";
    const secretAgentKey = "0x" + "cd".repeat(32);
    setEnv({
      USE_MOCKS: "false",
      NEXT_PUBLIC_CHAIN_ID: "11155111",
      RPC_URL: secretRpc,
      USDC_ADDRESS: ADDR,
      WETH_ADDRESS: ADDR,
      POOL_FEE: "500",
      QUOTER_V2_ADDRESS: ADDR,
      SWAP_ROUTER_ADDRESS: ADDR,
      LLM_ENABLED: "true",
      ANTHROPIC_API_KEY: secretApiKey,
      AGENT_PRIVATE_KEY: secretAgentKey,
    });

    const liveRes = await GET();
    expect(liveRes.status).toBe(200);
    const liveText = await liveRes.text();
    const liveBody = JSON.parse(liveText) as { ok: boolean; useMocks: boolean; chainId: number; poolFee: number };
    expect(liveBody.ok).toBe(true);
    expect(liveBody.useMocks).toBe(false);
    expect(liveBody.chainId).toBe(11155111);
    expect(liveBody.poolFee).toBe(500);
    expect(liveText).not.toContain(secretRpc);
    expect(liveText).not.toContain(secretApiKey);
    expect(liveText).not.toContain(secretAgentKey);
  });
});

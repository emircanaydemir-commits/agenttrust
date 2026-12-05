import { describe, expect, it } from "vitest";
import { parseServerEnv } from "~~/lib/env";

const ADDR = "0x" + "1".repeat(40);

const realEnv = {
  NEXT_PUBLIC_CHAIN_ID: "11155111",
  RPC_URL: "https://rpc.example.org",
  USDC_ADDRESS: ADDR,
  WETH_ADDRESS: ADDR,
  POOL_FEE: "3000",
  QUOTER_V2_ADDRESS: ADDR,
  SWAP_ROUTER_ADDRESS: ADDR,
};

describe("parseServerEnv", () => {
  it("mock mode works with an empty env and applies defaults", () => {
    const env = parseServerEnv({ USE_MOCKS: "true" });
    expect(env.USE_MOCKS).toBe(true);
    expect(env.MARKET_DATA_PROVIDER).toBe("coingecko");
    expect(env.LLM_ENABLED).toBe(false);
    expect(env.POLL_INTERVAL_S).toBe(60);
    expect(env.COOLDOWN_S).toBe(600);
  });

  it("real mode parses network values", () => {
    const env = parseServerEnv(realEnv);
    expect(env.USE_MOCKS).toBe(false);
    expect(env.NEXT_PUBLIC_CHAIN_ID).toBe(11155111);
    expect(env.POOL_FEE).toBe(3000);
  });

  it("real mode lists every missing required variable", () => {
    expect(() => parseServerEnv({ USE_MOCKS: "false", RPC_URL: "" })).toThrow(
      /NEXT_PUBLIC_CHAIN_ID[\s\S]*RPC_URL[\s\S]*SWAP_ROUTER_ADDRESS/,
    );
  });

  it("rejects malformed addresses", () => {
    expect(() => parseServerEnv({ ...realEnv, USDC_ADDRESS: "0x123" })).toThrow(/USDC_ADDRESS/);
  });

  it("LLM_ENABLED=true requires ANTHROPIC_API_KEY", () => {
    expect(() => parseServerEnv({ USE_MOCKS: "true", LLM_ENABLED: "true" })).toThrow(/ANTHROPIC_API_KEY/);
  });

  it("never prints secret values in errors", () => {
    const secret = "0x" + "ab".repeat(31) + "zz"; // malformed key
    try {
      parseServerEnv({ USE_MOCKS: "true", AGENT_PRIVATE_KEY: secret });
      throw new Error("expected failure");
    } catch (e) {
      expect(String(e)).toMatch(/AGENT_PRIVATE_KEY/);
      expect(String(e)).not.toContain(secret);
    }
  });

  it("treats RUNNER_AGENT_ENS as optional, normalizes valid names, and rejects invalid ones", () => {
    expect(parseServerEnv({ USE_MOCKS: "true", RUNNER_AGENT_ENS: "" }).RUNNER_AGENT_ENS).toBeUndefined();
    expect(parseServerEnv({ USE_MOCKS: "true", RUNNER_AGENT_ENS: "  Agent.AgentTrust.ETH  " }).RUNNER_AGENT_ENS).toBe(
      "agent.agenttrust.eth",
    );
    expect(() => parseServerEnv({ USE_MOCKS: "true", RUNNER_AGENT_ENS: "not-a-valid-ens" })).toThrow(
      /RUNNER_AGENT_ENS/,
    );
  });
});

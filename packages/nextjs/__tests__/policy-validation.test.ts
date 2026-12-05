import { describe, expect, it } from "vitest";
import { cleanAgentInput, validatePolicyFields } from "~~/components/agenttrust/autonomous/policy-validation";

const NOW = 1_800_000_000;
const FUTURE_ISO = new Date((NOW + 86_400) * 1000).toISOString().slice(0, 16);
const PAST_ISO = new Date((NOW - 86_400) * 1000).toISOString().slice(0, 16);

const validInput = {
  validUntil: FUTURE_ISO,
  budget: "100",
  maxTrade: "10",
  daily: "25",
  price: "50000",
  slippage: "0.5",
};

describe("validatePolicyFields (B7 inline form errors)", () => {
  it("parses valid fields into exact bigint contract values", () => {
    const res = validatePolicyFields(validInput, NOW);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.values.budget).toBe(100_000_000n);
      expect(res.values.maxAmountPerTrade).toBe(10_000_000n);
      expect(res.values.dailyLimit).toBe(25_000_000n);
      expect(res.values.maxUsdcPerEthX6).toBe(50_000_000_000n);
      expect(res.values.maxSlippageBps).toBe(50);
    }
  });

  it("flags budget and daily when daily limit exceeds total allowance", () => {
    const res = validatePolicyFields({ ...validInput, budget: "20", daily: "25" }, NOW);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.invalidFields).toEqual(["budget", "daily"]);
      expect(res.message).toMatch(/allowance/i);
    }
  });

  it("flags daily and maxTrade when daily limit is smaller than per-trade limit", () => {
    const res = validatePolicyFields({ ...validInput, maxTrade: "30", daily: "25" }, NOW);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.invalidFields).toEqual(["daily", "maxTrade"]);
      expect(res.message).toMatch(/daily limit/i);
    }
  });

  it("flags validUntil when expiry is in the past", () => {
    const res = validatePolicyFields({ ...validInput, validUntil: PAST_ISO }, NOW);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.invalidFields).toEqual(["validUntil"]);
    }
  });

  it("flags invalid price, slippage over 5%, and per-trade limit above 1,000 USDC", () => {
    expect(validatePolicyFields({ ...validInput, price: "0" }, NOW)).toMatchObject({
      ok: false,
      invalidFields: ["price"],
    });
    expect(validatePolicyFields({ ...validInput, slippage: "5.5" }, NOW)).toMatchObject({
      ok: false,
      invalidFields: ["slippage"],
    });
    expect(validatePolicyFields({ ...validInput, budget: "2000", daily: "2000", maxTrade: "1001" }, NOW)).toMatchObject(
      { ok: false, invalidFields: ["maxTrade"] },
    );
  });
});

describe("cleanAgentInput (T50 agent space trimming)", () => {
  it("trims leading and trailing spaces around ENS names and addresses", () => {
    expect(cleanAgentInput("  agent.agenttrust-demo.eth  ")).toEqual({
      ok: true,
      value: "agent.agenttrust-demo.eth",
    });
    expect(cleanAgentInput("\t 0x58aAb78686218ab0Df43DC5D9F6eF9428d2822D5 \n")).toEqual({
      ok: true,
      value: "0x58aAb78686218ab0Df43DC5D9F6eF9428d2822D5",
    });
  });

  it("returns a clear space-specific error when internal spaces are present", () => {
    expect(cleanAgentInput("agent.agenttrust-demo .eth")).toEqual({
      ok: false,
      message: "Remove spaces inside the agent address or ENS name.",
    });
    expect(cleanAgentInput("0x58aA 22D5")).toEqual({
      ok: false,
      message: "Remove spaces inside the agent address or ENS name.",
    });
  });

  it("rejects empty or whitespace-only input", () => {
    expect(cleanAgentInput("   ")).toEqual({
      ok: false,
      message: "Enter an agent wallet address or ENS name.",
    });
  });
});

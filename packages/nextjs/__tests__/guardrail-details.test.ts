import { describe, expect, it } from "vitest";
import {
  fixedDecimal,
  percentFromBps,
  pricePair,
  scenarioDetails,
  shortAddress,
  usdcPair,
} from "~~/lib/guardrails/details";
import {
  type GuardrailPolicy,
  type Scenario,
  type ScenarioId,
  buildScenarios,
  remainingToday,
} from "~~/lib/guardrails/scenarios";

const USER = "0x1CBA7da7EF26fA520D78f769241A884D9a90666a" as const;
const AGENT = "0x58aAb78686218ab0Df43DC5D9F6eF9428d2822D5" as const;
const NOW = 1_800_000_000;
const TODAY = BigInt(Math.floor(NOW / 86_400));
// 1 USDC buys this much WETH at about 47,100 USDC/ETH.
const QUOTE_OUT = 21_231_422_505_307n;

const policy: GuardrailPolicy = {
  agent: AGENT,
  maxAmountPerTrade: 5_000_000n, // 5 USDC
  dailyLimit: 20_000_000n, // 20 USDC
  maxUsdcPerEthX6: 49_500_000_000n, // 49,500 USDC/ETH
  maxSlippageBps: 100, // 1%
  validUntil: BigInt(NOW + 3_600),
};

let n = 0;
const ids = () => `0x${(++n).toString(16).padStart(64, "0")}` as `0x${string}`;

function scenarios(spentToday = 0n) {
  const list = buildScenarios({
    user: USER,
    policy,
    spentToday,
    spentDay: TODAY,
    quoteOut: QUOTE_OUT,
    now: NOW,
    newRequestId: ids,
  });
  const byId = (id: ScenarioId) => list.find(s => s.id === id) as Scenario;
  const ctx = { remainingToday: remainingToday(policy, spentToday, TODAY, NOW), quoteOut: QUOTE_OUT };
  return { byId, ctx };
}

const blocked = (errorName: string) => ({ status: "blocked" as const, errorName, reason: "" });

describe("formats", () => {
  it("USDC with 2 decimals, more only to tell two values apart", () => {
    expect(usdcPair(2_000_000n, 1_000_000n)).toEqual(["2.00 USDC", "1.00 USDC"]);
    expect(usdcPair(5_000_001n, 5_000_000n)).toEqual(["5.000001 USDC", "5.000000 USDC"]);
    expect(fixedDecimal(1_234_567_890n, 6, 2)).toBe("1,234.56");
  });

  it("prices with thousands separators in USDC/ETH", () => {
    expect(pricePair(52_000_000_000n, 49_500_000_000n)).toEqual(["52,000 USDC/ETH", "49,500 USDC/ETH"]);
    expect(pricePair(49_500_000_001n, 49_500_000_000n)).toEqual(["49,500.000001 USDC/ETH", "49,500.000000 USDC/ETH"]);
  });

  it("slippage as a percent with 2 decimals", () => {
    expect(percentFromBps(600)).toBe("6.00%");
    expect(percentFromBps(100)).toBe("1.00%");
    expect(percentFromBps(50)).toBe("0.50%");
  });

  it("short addresses", () => {
    expect(shortAddress(AGENT)).toBe("0x58aA…22D5");
  });
});

describe("scenarioDetails", () => {
  it("stranger: who can trade, the sender vs your agent (with its ENS name when known)", () => {
    const { byId, ctx } = scenarios();
    const d = scenarioDetails(byId("stranger"), policy, blocked("NotAuthorizedAgent"), {
      ...ctx,
      agentName: "agent.agenttrust-demo.eth",
    });
    expect(d.rule).toBe("Who can trade");
    expect(d.tried).toBe("Sent from 0x0000…dEaD");
    expect(d.limit).toBe("Your agent: agent.agenttrust-demo.eth (0x58aA…22D5)");
    expect(d.otherChecks.map(c => c.rule)).toEqual(["per-trade", "price", "slippage", "daily"]);
    expect(d.otherChecks.every(c => c.ok)).toBe(true);
    expect(d.contractAnswer).toBe("NotAuthorizedAgent");
    expect(d.source).toBe("TradeVault.executeBuyFor");
  });

  it("per-trade: tried vs your limit; every other rule passes", () => {
    const { byId, ctx } = scenarios();
    const d = scenarioDetails(byId("per-trade"), policy, blocked("PolicyLimitExceeded"), ctx);
    expect(d.rule).toBe("Per-trade limit");
    expect(d.tried).toBe("Tried 5.000001 USDC");
    expect(d.limit).toBe("Your limit 5.000000 USDC");
    expect(d.otherChecks.every(c => c.ok)).toBe(true);
    expect(d.otherChecks.find(c => c.rule === "price")).toMatchObject({
      value: "49,500 USDC/ETH",
      limit: "49,500 USDC/ETH",
    });
    expect(d.contractAnswer).toBe("PolicyLimitExceeded");
  });

  it("per-trade: a daily budget that is also exceeded is shown honestly, with why it did not decide", () => {
    const { byId, ctx } = scenarios(17_000_000n); // 3 USDC left today
    const d = scenarioDetails(byId("per-trade"), policy, blocked("PolicyLimitExceeded"), ctx);
    const daily = d.otherChecks.find(c => c.rule === "daily");
    expect(daily).toMatchObject({ ok: false, value: "5.00 USDC", limit: "3.00 USDC left today" });
    expect(daily?.note).toMatch(/stops at the per-trade limit first/);
    expect(d.otherChecks.filter(c => c.rule !== "daily").every(c => c.ok)).toBe(true);
  });

  it("price: tried vs your max", () => {
    const { byId, ctx } = scenarios();
    const d = scenarioDetails(byId("price"), policy, blocked("PolicyLimitExceeded"), ctx);
    expect(d.rule).toBe("Max price");
    expect(d.tried).toBe("Tried 49,500.000001 USDC/ETH");
    expect(d.limit).toBe("Your max 49,500.000000 USDC/ETH");
    expect(d.otherChecks.every(c => c.ok)).toBe(true);
    expect(d.otherChecks.find(c => c.rule === "slippage")).toMatchObject({ value: "1.00%", limit: "1.00%" });
  });

  it("slippage: tried vs your max, as percents", () => {
    const { byId, ctx } = scenarios();
    const d = scenarioDetails(byId("slippage"), policy, blocked("PolicyLimitExceeded"), ctx);
    expect(d.rule).toBe("Max slippage");
    expect(d.tried).toBe("Tried 1.01%");
    expect(d.limit).toBe("Your max 1.00%");
    expect(d.otherChecks.every(c => c.ok)).toBe(true);
  });

  it("daily: tried vs what is left today", () => {
    const { byId, ctx } = scenarios(17_000_000n);
    const s = byId("daily");
    expect(s.skip).toBeUndefined();
    const d = scenarioDetails(s, policy, blocked("PolicyLimitExceeded"), ctx);
    expect(d.rule).toBe("Daily limit");
    expect(d.tried).toBe("Tried 3.000001 USDC");
    expect(d.limit).toBe("Left today 3.000000 USDC");
    expect(d.otherChecks.every(c => c.ok)).toBe(true);
  });

  it("allowed: amount at the quoted price, inside every limit, accepted", () => {
    const { byId, ctx } = scenarios();
    const d = scenarioDetails(byId("allowed"), policy, { status: "allowed", reason: "" }, ctx);
    expect(d.rule).toBe("Inside every limit");
    expect(d.tried).toMatch(/^1\.00 USDC at 4\d,\d{3} USDC\/ETH, inside every limit$/);
    expect(d.otherChecks).toHaveLength(5);
    expect(d.otherChecks.every(c => c.ok)).toBe(true);
    expect(d.contractAnswer).toBe("Accepted");
  });

  it("contract answer: null before the simulation, the real error name when unexpected", () => {
    const { byId, ctx } = scenarios();
    expect(scenarioDetails(byId("price"), policy, undefined, ctx).contractAnswer).toBeNull();
    const d = scenarioDetails(
      byId("price"),
      policy,
      { status: "unexpected", errorName: "PolicyExpired", reason: "" },
      ctx,
    );
    expect(d.contractAnswer).toBe("PolicyExpired");
  });
});

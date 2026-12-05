import { describe, expect, it } from "vitest";
import { scenarioDetails } from "~~/lib/guardrails/details";
import { type GuardrailPolicy, buildScenarios, classifyResult } from "~~/lib/guardrails/scenarios";

const policy: GuardrailPolicy = {
  agent: "0x0000000000000000000000000000000000000042",
  maxAmountPerTrade: 2_000_000n,
  dailyLimit: 10_000_000n,
  maxUsdcPerEthX6: 49_500_000_000n,
  maxSlippageBps: 100,
  validUntil: 90_000n,
};
const user = "0x0000000000000000000000000000000000000043";
const now = 86_500;

function scenarios(remaining: bigint, quoteOut: bigint | undefined = 40_000_000_000_000n) {
  return buildScenarios({
    user,
    policy,
    spentToday: policy.dailyLimit - remaining,
    spentDay: 1n,
    now,
    quoteOut,
    newRequestId: () => `0x${"0".repeat(64)}`,
  });
}

describe("guardrail scenario details", () => {
  it.each([
    ["stranger", "Who can trade", "0x000000000000000000000000000000000000dEaD", policy.agent],
    ["per-trade", "Per-trade limit", "2.000001 USDC", "2.00 USDC"],
    ["price", "Max price", "49,500.000001 USDC/ETH", "49,500.00 USDC/ETH"],
    ["slippage", "Max slippage", "1.01%", "1%"],
    ["daily", "Daily limit", "1.500001 USDC", "1.50 USDC"],
  ] as const)("shows the exact %s attempt and limit", (id, rule, tried, limit) => {
    const remaining = id === "daily" ? 1_500_000n : 5_000_000n;
    const scenario = scenarios(remaining).find(row => row.id === id)!;
    const result = classifyResult(scenario, { ok: false, errorName: scenario.expectedError });
    const details = scenarioDetails(scenario, policy, remaining, result, false);
    expect(details).toMatchObject({ rule, tried, limit, contractAnswer: scenario.expectedError });
    expect(details.otherChecks).toHaveLength(4);
    expect(details.otherChecks.every(check => check.ok)).toBe(true);
  });

  it("shows all five passing checks, the allowed amount, and the real contract answer", () => {
    const scenario = scenarios(5_000_000n).find(row => row.id === "allowed")!;
    const details = scenarioDetails(scenario, policy, 5_000_000n, classifyResult(scenario, { ok: true }));
    expect(details).toMatchObject({
      rule: "Inside every limit",
      tried: "1.00 USDC at up to 49,500.00 USDC/ETH",
      contractAnswer: "Accepted",
    });
    expect(details.otherChecks).toHaveLength(5);
    expect(details.otherChecks.every(check => check.ok)).toBe(true);
  });

  it("does not claim that the daily check passes if the per-trade attempt also exceeds it", () => {
    const scenario = scenarios(1_500_000n).find(row => row.id === "per-trade")!;
    expect(scenarioDetails(scenario, policy, 1_500_000n).otherChecks).toContainEqual({
      label: "Daily limit",
      value: "2.000001 USDC",
      limit: "1.50 USDC",
      ok: false,
    });
  });

  it("distinguishes skipped, unexpectedly accepted, and unnamed failures", () => {
    const [stranger] = scenarios(5_000_000n);
    const skipped = scenarios(5_000_000n).find(row => row.id === "daily")!;
    expect(scenarioDetails(skipped, policy, 5_000_000n).contractAnswer).toBe("Skipped");
    expect(
      scenarioDetails(stranger, policy, 5_000_000n, classifyResult(stranger, { ok: true }), true).contractAnswer,
    ).toBe("Accepted");
    expect(
      scenarioDetails(stranger, policy, 5_000_000n, classifyResult(stranger, { ok: false }), false).contractAnswer,
    ).toBe("No contract error returned");
  });
});

import { BaseError } from "viem";
import { describe, expect, it } from "vitest";
import {
  ALLOWED_TEST_AMOUNT_USDC6,
  type GuardrailPolicy,
  STRANGER_ADDRESS,
  allowedTradeAmount,
  buildScenarios,
  classifyResult,
  isPolicyActive,
  outcomeFromError,
  remainingToday,
  summarize,
} from "~~/lib/guardrails/scenarios";

const USER = "0x1CBA7da7EF26fA520D78f769241A884D9a90666a" as const;
const AGENT = "0x00000000000000000000000000000000000A6E17" as const;
const NOW = 1_800_000_000;
const TODAY = BigInt(Math.floor(NOW / 86_400));

const policy: GuardrailPolicy = {
  agent: AGENT,
  maxAmountPerTrade: 5_000_000n, // 5 USDC
  dailyLimit: 20_000_000n, // 20 USDC
  maxUsdcPerEthX6: 5_000_000_000n, // 5,000 USDC/ETH
  maxSlippageBps: 100,
  validUntil: BigInt(NOW + 3_600),
};

let n = 0;
const ids = () => `0x${(++n).toString(16).padStart(64, "0")}` as const;

function build(overrides: Partial<Parameters<typeof buildScenarios>[0]> = {}) {
  return buildScenarios({
    user: USER,
    policy,
    spentToday: 0n,
    spentDay: TODAY,
    quoteOut: 211_000_000_000_000n,
    now: NOW,
    newRequestId: ids,
    ...overrides,
  });
}

const byId = (list: ReturnType<typeof build>, id: string) => list.find(s => s.id === id);

describe("policy helpers", () => {
  it("treats a missing or expired policy as inactive", () => {
    expect(isPolicyActive(policy, NOW)).toBe(true);
    expect(isPolicyActive({ ...policy, validUntil: BigInt(NOW - 1) }, NOW)).toBe(false);
    expect(isPolicyActive({ ...policy, agent: "0x0000000000000000000000000000000000000000" }, NOW)).toBe(false);
  });

  it("counts today's spend only when spentDay is today, like the contract", () => {
    expect(remainingToday(policy, 3_000_000n, TODAY, NOW)).toBe(17_000_000n);
    expect(remainingToday(policy, 3_000_000n, TODAY - 1n, NOW)).toBe(20_000_000n);
    expect(remainingToday(policy, 25_000_000n, TODAY, NOW)).toBe(0n);
  });

  it("picks a small allowed amount inside every limit", () => {
    expect(allowedTradeAmount(policy, 0n, TODAY, NOW)).toBe(ALLOWED_TEST_AMOUNT_USDC6);
    expect(allowedTradeAmount({ ...policy, maxAmountPerTrade: 400_000n }, 0n, TODAY, NOW)).toBe(400_000n);
    expect(allowedTradeAmount(policy, 19_500_000n, TODAY, NOW)).toBe(500_000n);
    expect(allowedTradeAmount(policy, 20_000_000n, TODAY, NOW)).toBe(0n);
  });
});

describe("buildScenarios", () => {
  it("builds one rule-breaking trade per limit plus one allowed trade", () => {
    const list = build();
    expect(list.map(s => s.id)).toEqual(["stranger", "per-trade", "price", "slippage", "daily", "allowed"]);
    for (const s of list) {
      expect(s.params.deadline).toBe(BigInt(NOW + 90));
      expect(s.params.requestId).toMatch(/^0x[0-9a-f]{64}$/);
    }
    expect(new Set(list.map(s => s.params.requestId)).size).toBe(list.length);
  });

  it("stranger: same valid trade, sent by an address that is not the agent", () => {
    const s = byId(build(), "stranger")!;
    expect(s.sender).toBe(STRANGER_ADDRESS);
    expect(s.sender).not.toBe(AGENT);
    expect(s.expect).toBe("blocked");
    expect(s.expectedError).toBe("NotAuthorizedAgent");
    expect(s.params.amountIn).toBe(ALLOWED_TEST_AMOUNT_USDC6);
  });

  it("uses another stranger address if the agent is 0x…dEaD", () => {
    const s = byId(build({ policy: { ...policy, agent: STRANGER_ADDRESS } }), "stranger")!;
    expect(s.sender.toLowerCase()).not.toBe(STRANGER_ADDRESS.toLowerCase());
  });

  it("breaks exactly one limit in each blocked scenario", () => {
    const list = build();
    const perTrade = byId(list, "per-trade")!;
    expect(perTrade.sender).toBe(AGENT);
    expect(perTrade.params.amountIn).toBe(5_000_001n);
    expect(perTrade.params.maxUsdcPerEthX6).toBe(policy.maxUsdcPerEthX6);
    expect(perTrade.expectedError).toBe("PolicyLimitExceeded");

    const price = byId(list, "price")!;
    expect(price.params.maxUsdcPerEthX6).toBe(5_000_000_001n);
    expect(price.params.amountIn).toBe(ALLOWED_TEST_AMOUNT_USDC6);
    expect(price.params.maxSlippageBps).toBe(100);

    const slippage = byId(list, "slippage")!;
    expect(slippage.params.maxSlippageBps).toBe(101);
    expect(slippage.params.maxUsdcPerEthX6).toBe(policy.maxUsdcPerEthX6);
  });

  it("skips the slippage scenario when the policy already allows the contract maximum (500 bps)", () => {
    const list = build({ policy: { ...policy, maxSlippageBps: 500 } });
    expect(byId(list, "slippage")).toBeUndefined();
  });

  it("daily limit: only when the remaining budget is below the per-trade limit", () => {
    const notNow = byId(build(), "daily")!;
    expect(notNow.skip).toBe("Not applicable right now: your remaining daily budget is above the per-trade limit.");

    const list = build({ spentToday: 17_000_000n }); // 3 USDC left, per-trade 5
    const daily = byId(list, "daily")!;
    expect(daily.skip).toBeUndefined();
    expect(daily.params.amountIn).toBe(3_000_001n);
    expect(daily.params.amountIn <= policy.maxAmountPerTrade).toBe(true);
    expect(daily.expectedError).toBe("PolicyLimitExceeded");
  });

  it("allowed: inside every limit and uses the live quote", () => {
    const s = byId(build(), "allowed")!;
    expect(s.expect).toBe("allowed");
    expect(s.sender).toBe(AGENT);
    expect(s.params.amountIn).toBe(ALLOWED_TEST_AMOUNT_USDC6);
    expect(s.params.maxUsdcPerEthX6).toBe(policy.maxUsdcPerEthX6);
    expect(s.params.maxSlippageBps).toBe(policy.maxSlippageBps);
    expect(s.params.quoteOut).toBe(211_000_000_000_000n);
    expect(s.skip).toBeUndefined();
  });

  it("allowed: skipped without a live quote (never a made-up quote)", () => {
    const s = byId(build({ quoteOut: undefined }), "allowed")!;
    expect(s.skip).toBe("Skipped: no live quote.");
    expect(s.params.quoteOut).toBe(0n);
  });

  it("allowed: not applicable when today's budget is used up", () => {
    const s = byId(build({ spentToday: 20_000_000n }), "allowed")!;
    expect(s.skip).toBe("Not applicable right now: your daily budget is used up.");
  });
});

describe("classifyResult", () => {
  const list = build();
  const stranger = byId(list, "stranger")!;
  const allowed = byId(list, "allowed")!;

  it("blocked with the expected error", () => {
    const r = classifyResult(stranger, { ok: false, errorName: "NotAuthorizedAgent" });
    expect(r.status).toBe("blocked");
    expect(r.errorName).toBe("NotAuthorizedAgent");
  });

  it("a rule-breaking trade that goes through is unexpected", () => {
    const r = classifyResult(stranger, { ok: true });
    expect(r.status).toBe("unexpected");
    expect(r.reason).toMatch(/accepted/);
  });

  it("a rule-breaking trade rejected for another reason is unexpected, not a fake block", () => {
    const r = classifyResult(stranger, { ok: false, errorName: "PolicyExpired" });
    expect(r.status).toBe("unexpected");
    expect(r.reason).toContain("PolicyExpired");
  });

  it("allowed trade that simulates fine is allowed", () => {
    expect(classifyResult(allowed, { ok: true }).status).toBe("allowed");
  });

  it("allowed trade that fails is unexpected with an honest reason", () => {
    expect(classifyResult(allowed, { ok: false, errorName: "ERC20InsufficientAllowance" })).toEqual({
      status: "unexpected",
      errorName: "ERC20InsufficientAllowance",
      reason: "This trade is inside your limits but would fail now: USDC allowance is too low.",
    });
    expect(classifyResult(allowed, { ok: false, errorName: "ERC20InsufficientBalance" }).reason).toBe(
      "This trade is inside your limits but would fail now: USDC balance is too low.",
    );
    expect(classifyResult(allowed, { ok: false }).reason).toBe(
      "This trade is inside your limits but would fail now: the simulation did not return a reason.",
    );
  });
});

describe("outcomeFromError", () => {
  it("maps ERC-20 revert strings to error names", () => {
    expect(outcomeFromError(new BaseError("ERC20: transfer amount exceeds allowance"))).toEqual({
      ok: false,
      errorName: "ERC20InsufficientAllowance",
    });
    expect(outcomeFromError(new BaseError("ERC20: transfer amount exceeds balance"))).toEqual({
      ok: false,
      errorName: "ERC20InsufficientBalance",
    });
  });

  it("finds TradeVault custom errors by name and returns nothing for unknown errors", () => {
    expect(outcomeFromError(new Error('reverted with custom error "PolicyLimitExceeded()"'))).toEqual({
      ok: false,
      errorName: "PolicyLimitExceeded",
    });
    expect(outcomeFromError(new Error("network down"))).toEqual({ ok: false, errorName: undefined });
  });
});

describe("summarize", () => {
  it("counts only rule-breaking scenarios that ran", () => {
    expect(
      summarize([
        { expect: "blocked", status: "blocked" },
        { expect: "blocked", status: "blocked" },
        { expect: "blocked", status: "unexpected" },
        { expect: "blocked", status: "skipped" },
        { expect: "allowed", status: "allowed" },
      ]),
    ).toBe("TradeVault blocked 2 of 3 rule-breaking trades.");
  });
});

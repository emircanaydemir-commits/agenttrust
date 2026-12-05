import { describe, expect, it } from "vitest";
import { hasActiveAgentPolicy, sharedAllowanceWarning } from "~~/lib/manual-approval";

const NOW = 1_800_000_000;
const AGENT = "0x58aAb78686218ab0Df43DC5D9F6eF9428d2822D5";
const ZERO = "0x0000000000000000000000000000000000000000";

describe("hasActiveAgentPolicy", () => {
  it("is false without a policy, for the zero agent, or after expiry; true until validUntil", () => {
    expect(hasActiveAgentPolicy(undefined, undefined, NOW)).toBe(false);
    expect(hasActiveAgentPolicy(ZERO, BigInt(NOW + 60), NOW)).toBe(false);
    expect(hasActiveAgentPolicy(AGENT, BigInt(NOW - 1), NOW)).toBe(false);
    expect(hasActiveAgentPolicy(AGENT, BigInt(NOW), NOW)).toBe(true); // same rule as the contract
    expect(hasActiveAgentPolicy(AGENT, NOW + 60, NOW)).toBe(true);
  });
});

describe("sharedAllowanceWarning (security finding O1)", () => {
  const base = { policyAgent: AGENT, validUntil: BigInt(NOW + 3_600), now: NOW };

  it("says nothing when no agent policy shares the allowance", () => {
    expect(sharedAllowanceWarning({ ...base, policyAgent: ZERO, allowance: 0n, amountIn: 5_000_000n })).toBeNull();
    expect(
      sharedAllowanceWarning({ ...base, validUntil: BigInt(NOW - 1), allowance: 0n, amountIn: 5_000_000n }),
    ).toBeNull();
  });

  it("warns that approving replaces the agent budget and could let the agent spend more", () => {
    // Agent budget left: 100 USDC. Manual trade of 1,000 USDC needs a new approval.
    const text = sharedAllowanceWarning({ ...base, allowance: 100_000_000n, amountIn: 1_000_000_000n });
    expect(text).toMatch(/replaces your agent's remaining budget \(100 USDC\)/);
    expect(text).toMatch(/the agent can spend up to 1000 USDC/);
    expect(text).toMatch(/per-trade and daily limits/);
  });

  it("warns that a Manual trade inside the current allowance uses up part of the agent budget", () => {
    const text = sharedAllowanceWarning({ ...base, allowance: 100_000_000n, amountIn: 5_000_000n });
    expect(text).toMatch(/drops from 100 USDC to 95 USDC/);
  });

  it("waits for the allowance before warning", () => {
    expect(sharedAllowanceWarning({ ...base, allowance: undefined, amountIn: 5_000_000n })).toBeNull();
  });
});

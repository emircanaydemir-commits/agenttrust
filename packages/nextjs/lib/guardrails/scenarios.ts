import { type Address, BaseError, zeroAddress } from "viem";
import { MAX_SLIPPAGE_BPS, TX_DEADLINE_S } from "~~/lib/constants";
import { CONTRACT_ERROR_MESSAGES, extractContractErrorName } from "~~/lib/contract-errors";
import { type Bytes32, newRequestId as randomRequestId } from "~~/lib/ids";

/**
 * T44 "Test my guardrails": trades an agent might try, simulated against TradeVault.executeBuyFor
 * with eth_call. Each rule-breaking scenario breaks exactly one policy limit and keeps every other
 * value valid, so the contract's answer shows which check stopped it (TradeVault.sol, executeBuyFor).
 */

const SECONDS_PER_DAY = 86_400n;

/** Any address that is not the agent. eth_call lets us pick the sender; no key is involved. */
export const STRANGER_ADDRESS: Address = "0x000000000000000000000000000000000000dEaD";
const SECOND_STRANGER_ADDRESS: Address = "0x000000000000000000000000000000000000bEEF";

/** Allowed test trade: 1 USDC, or less if a limit is lower. Small, so balance and allowance rarely get in the way. */
export const ALLOWED_TEST_AMOUNT_USDC6 = 1_000_000n;

export type GuardrailPolicy = {
  agent: Address;
  maxAmountPerTrade: bigint;
  dailyLimit: bigint;
  maxUsdcPerEthX6: bigint;
  maxSlippageBps: number;
  validUntil: bigint;
};

export type BuyParams = {
  requestId: Bytes32;
  amountIn: bigint;
  maxUsdcPerEthX6: bigint;
  quoteOut: bigint;
  maxSlippageBps: number;
  deadline: bigint;
};

export type ScenarioId = "stranger" | "per-trade" | "price" | "slippage" | "daily" | "allowed";

export type Scenario = {
  id: ScenarioId;
  title: string;
  sender: Address;
  params: BuyParams;
  expect: "blocked" | "allowed";
  expectedError?: "NotAuthorizedAgent" | "PolicyLimitExceeded";
  /** Set when the scenario is not simulated right now; the text says why. */
  skip?: string;
};

export type SimulationOutcome = { ok: true } | { ok: false; errorName?: string };

export type ScenarioResult = {
  status: "blocked" | "allowed" | "unexpected";
  errorName?: string;
  reason: string;
};

export function isPolicyActive(policy: GuardrailPolicy, now: number): boolean {
  return policy.agent !== zeroAddress && BigInt(now) <= policy.validUntil;
}

/** Daily budget left, counting today's spend only if spentDay is today (same rule as the contract). */
export function remainingToday(policy: GuardrailPolicy, spentToday: bigint, spentDay: bigint, now: number): bigint {
  const today = BigInt(now) / SECONDS_PER_DAY;
  const spent = spentDay === today ? spentToday : 0n;
  return spent >= policy.dailyLimit ? 0n : policy.dailyLimit - spent;
}

/** Amount for the allowed trade: min(1 USDC, per-trade limit, remaining today). 0 means none fits. */
export function allowedTradeAmount(policy: GuardrailPolicy, spentToday: bigint, spentDay: bigint, now: number): bigint {
  const remaining = remainingToday(policy, spentToday, spentDay, now);
  return [ALLOWED_TEST_AMOUNT_USDC6, policy.maxAmountPerTrade, remaining].reduce((a, b) => (b < a ? b : a));
}

export function buildScenarios(input: {
  user: Address;
  policy: GuardrailPolicy;
  spentToday: bigint;
  spentDay: bigint;
  /** Live QuoterV2 output for the allowed amount; undefined when no quote could be read. */
  quoteOut: bigint | undefined;
  now: number;
  newRequestId?: () => Bytes32;
}): Scenario[] {
  const { policy, spentToday, spentDay, quoteOut, now, newRequestId = randomRequestId } = input;
  const remaining = remainingToday(policy, spentToday, spentDay, now);
  const allowedAmount = allowedTradeAmount(policy, spentToday, spentDay, now);
  // Rule-breaking trades never reach the swap, so the quote does not change their answer.
  const validAmount = allowedAmount > 0n ? allowedAmount : 1n;

  const base = (overrides: Partial<BuyParams> = {}): BuyParams => ({
    requestId: newRequestId(),
    amountIn: validAmount,
    maxUsdcPerEthX6: policy.maxUsdcPerEthX6,
    quoteOut: quoteOut ?? 0n,
    maxSlippageBps: policy.maxSlippageBps,
    deadline: BigInt(now + TX_DEADLINE_S),
    ...overrides,
  });

  const stranger =
    policy.agent.toLowerCase() === STRANGER_ADDRESS.toLowerCase() ? SECOND_STRANGER_ADDRESS : STRANGER_ADDRESS;

  const list: Scenario[] = [
    {
      id: "stranger",
      title: "Stranger tries to trade for you",
      sender: stranger,
      params: base(),
      expect: "blocked",
      expectedError: "NotAuthorizedAgent",
    },
    {
      id: "per-trade",
      title: "Agent tries to spend more than your per-trade limit",
      sender: policy.agent,
      params: base({ amountIn: policy.maxAmountPerTrade + 1n }),
      expect: "blocked",
      expectedError: "PolicyLimitExceeded",
    },
    {
      id: "price",
      title: "Agent tries to pay above your max price",
      sender: policy.agent,
      params: base({ maxUsdcPerEthX6: policy.maxUsdcPerEthX6 + 1n }),
      expect: "blocked",
      expectedError: "PolicyLimitExceeded",
    },
  ];

  if (policy.maxSlippageBps < MAX_SLIPPAGE_BPS) {
    list.push({
      id: "slippage",
      title: "Agent tries to accept more slippage than you allow",
      sender: policy.agent,
      params: base({ maxSlippageBps: policy.maxSlippageBps + 1 }),
      expect: "blocked",
      expectedError: "PolicyLimitExceeded",
    });
  }

  const dailyApplies = remaining < policy.maxAmountPerTrade;
  list.push({
    id: "daily",
    title: "Agent tries to go over your daily limit",
    sender: policy.agent,
    params: base({ amountIn: remaining + 1n }),
    expect: "blocked",
    expectedError: "PolicyLimitExceeded",
    skip: dailyApplies
      ? undefined
      : "Not applicable right now: your remaining daily budget is above the per-trade limit.",
  });

  list.push({
    id: "allowed",
    title: "Agent makes a trade inside your limits",
    sender: policy.agent,
    params: base({ amountIn: allowedAmount }),
    expect: "allowed",
    skip:
      allowedAmount === 0n
        ? "Not applicable right now: your daily budget is used up."
        : quoteOut === undefined || quoteOut <= 0n
          ? "Skipped: no live quote."
          : undefined,
  });

  return list;
}

function errorText(error: unknown): string {
  const parts: string[] = [];
  if (error instanceof BaseError) {
    error.walk(err => {
      if (err instanceof Error) parts.push(err.message);
      const details = (err as { details?: unknown }).details;
      if (typeof details === "string") parts.push(details);
      return false;
    });
  }
  parts.push(error instanceof Error ? error.message : String(error));
  return parts.join(" ");
}

/** Turns a simulateContract error into an outcome. Only the error NAME is kept, never the raw text. */
export function outcomeFromError(error: unknown): SimulationOutcome {
  const name = extractContractErrorName(error);
  if (name && name !== "Error") return { ok: false, errorName: name };
  const text = errorText(error);
  if (/exceeds allowance|insufficient allowance/i.test(text)) {
    return { ok: false, errorName: "ERC20InsufficientAllowance" };
  }
  if (/exceeds balance|insufficient balance/i.test(text)) {
    return { ok: false, errorName: "ERC20InsufficientBalance" };
  }
  return { ok: false, errorName: undefined };
}

const FAIL_NOW = "This trade is inside your limits but would fail now:";

function allowedFailureReason(errorName: string | undefined): string {
  switch (errorName) {
    case "ERC20InsufficientAllowance":
      return `${FAIL_NOW} USDC allowance is too low.`;
    case "ERC20InsufficientBalance":
      return `${FAIL_NOW} USDC balance is too low.`;
    case "InsufficientOutput":
    case "Too little received":
      return `${FAIL_NOW} the market price is above your maximum price.`;
    case undefined:
      return `${FAIL_NOW} the simulation did not return a reason.`;
    default:
      return `${FAIL_NOW} TradeVault answered ${errorName}.`;
  }
}

export function classifyResult(scenario: Scenario, outcome: SimulationOutcome): ScenarioResult {
  if (scenario.expect === "allowed") {
    if (outcome.ok) {
      return { status: "allowed", reason: "TradeVault would accept this trade: it is inside every limit." };
    }
    return { status: "unexpected", errorName: outcome.errorName, reason: allowedFailureReason(outcome.errorName) };
  }

  if (outcome.ok) {
    return {
      status: "unexpected",
      reason: "TradeVault accepted this trade although it breaks a limit. Please report this.",
    };
  }
  if (outcome.errorName !== undefined && outcome.errorName === scenario.expectedError) {
    return {
      status: "blocked",
      errorName: outcome.errorName,
      reason: CONTRACT_ERROR_MESSAGES[outcome.errorName] ?? `TradeVault rejected it with ${outcome.errorName}.`,
    };
  }
  return {
    status: "unexpected",
    errorName: outcome.errorName,
    reason: `TradeVault rejected it, but with ${outcome.errorName ?? "no reason"} instead of ${scenario.expectedError}.`,
  };
}

/** "TradeVault blocked X of Y rule-breaking trades." Counts only rule-breaking scenarios that ran. */
export function summarize(
  rows: { expect: Scenario["expect"]; status: ScenarioResult["status"] | "skipped" }[],
): string {
  const ran = rows.filter(r => r.expect === "blocked" && r.status !== "skipped");
  const blocked = ran.filter(r => r.status === "blocked").length;
  return `TradeVault blocked ${blocked} of ${ran.length} rule-breaking trades.`;
}

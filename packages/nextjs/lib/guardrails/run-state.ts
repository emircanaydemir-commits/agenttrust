import type { GuardrailPolicy, Scenario, ScenarioResult } from "./scenarios";

/**
 * T44b: results of "Test my guardrails" belong to the context that started the run
 * (connected account, chain and active policy). When the context changes the results are cleared,
 * and a run that finishes for an old context is ignored, so a result for wallet A never shows under wallet B.
 */

/** T54: the policy and budget read on-chain for the run, so "Show details" shows the values actually tested. */
export interface GuardrailRunSnapshot {
  policy: GuardrailPolicy;
  /** USDC (6 decimals) left in today's budget at the run's block. */
  remainingToday: bigint;
  /** Live quote for the allowed trade; undefined when none could be read. */
  quoteOut?: bigint;
}

export type GuardrailRow = {
  scenario: Scenario;
  state: "pending" | "running" | "skipped" | "done";
  result?: ScenarioResult;
  snapshot?: GuardrailRunSnapshot;
};

export interface GuardrailContextInput {
  account?: string;
  chainId?: number;
  policy?: GuardrailPolicy;
  /** Whether the policy is active right now. An inactive policy counts as "no policy". */
  active: boolean;
}

/** Stable key for the context of a run. null when no wallet is connected. */
export function guardrailContextKey({ account, chainId, policy, active }: GuardrailContextInput): string | null {
  if (!account || chainId === undefined) return null;
  const policyPart =
    policy && active
      ? [
          policy.agent.toLowerCase(),
          policy.maxAmountPerTrade,
          policy.dailyLimit,
          policy.maxUsdcPerEthX6,
          policy.maxSlippageBps,
          policy.validUntil,
        ].join(",")
      : "none";
  return `${chainId}:${account.toLowerCase()}:${policyPart}`;
}

export interface GuardrailRunState {
  /** Context the state belongs to. */
  key: string | null;
  /** Id of the run whose results may be shown. 0 = no run. */
  runId: number;
  rows: GuardrailRow[] | null;
  running: boolean;
  failed: boolean;
}

export type GuardrailRunAction =
  | { type: "context"; key: string | null }
  | { type: "start"; runId: number; key: string | null }
  | { type: "rows"; runId: number; key: string | null; rows: GuardrailRow[] }
  | { type: "fail"; runId: number; key: string | null }
  | { type: "finish"; runId: number; key: string | null };

export function initialRunState(key: string | null): GuardrailRunState {
  return { key, runId: 0, rows: null, running: false, failed: false };
}

export function guardrailRunReducer(state: GuardrailRunState, action: GuardrailRunAction): GuardrailRunState {
  switch (action.type) {
    case "context":
      // New wallet, chain or policy: drop everything, including the run in progress.
      return action.key === state.key ? state : initialRunState(action.key);
    case "start":
      if (action.key !== state.key) return state;
      return { key: state.key, runId: action.runId, rows: null, running: true, failed: false };
    default:
      // A result from an older run or another context is never written.
      if (action.runId !== state.runId || action.key !== state.key) return state;
      if (action.type === "rows") return { ...state, rows: action.rows };
      if (action.type === "fail") return { ...state, failed: true };
      return { ...state, running: false };
  }
}

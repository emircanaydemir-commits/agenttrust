import type { RevalidationIssue } from "~~/lib/analysis/revalidate";
import { analysisScenarios, mockAnalysis } from "~~/lib/mock/analysis-fixtures";
import type { TradeFlowStatus } from "~~/lib/trade-flow/reducer";
import type { AnalysisResult, UserConditions } from "~~/lib/types";

/**
 * T21b: pure view rules for TradeActions (ARCHITECTURE.md 8.2–8.3).
 * The sign button is enabled only in AWAITING_SIGNATURE, after previewMinOut matched and the simulation passed.
 * In QUOTE_EXPIRED every action is disabled except "Analyze again".
 */
export interface TradeGuards {
  connected: boolean;
  quoteTokenMismatch: boolean;
  previewVerified: boolean;
  simulationReady: boolean;
  busy: boolean; // approving, waiting for a receipt, or executing
}

export interface TradeView {
  showApprove: boolean;
  approveEnabled: boolean;
  showSign: boolean;
  signEnabled: boolean;
  recheckEnabled: boolean;
  showReanalyze: boolean;
}

export type SimulatedScenario = (typeof analysisScenarios)[number]["id"];

export interface SimulatedRun {
  analysis: AnalysisResult;
  analyzedFor: `0x${string}`;
}

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as const;

/** Returns the connected wallet address at analysis time, or the zero address when disconnected. */
export function walletAtAnalysis(address: string | undefined): `0x${string}` {
  return typeof address === "string" && /^0x[0-9a-fA-F]{40}$/.test(address) ? (address as `0x${string}`) : ZERO_ADDRESS;
}

/** Creates a simulated analysis snapshot pinned to the wallet connected at that moment. */
export function runSimulatedAnalysis(
  scenario: SimulatedScenario,
  conditions: UserConditions,
  connectedAddress: string | undefined,
  now: number,
): SimulatedRun {
  return {
    analysis: mockAnalysis(scenario, conditions, now),
    analyzedFor: walletAtAnalysis(connectedAddress),
  };
}

/** Resolves the analyzedFor prop passed from Home to TradeActions (pinned for both live and simulated runs). */
export function resolveTradeAnalyzedFor(
  source: "live" | SimulatedScenario,
  liveAnalyzedFor: `0x${string}`,
  simulatedRun: SimulatedRun | null,
): `0x${string}` {
  return source === "live" ? liveAnalyzedFor : (simulatedRun?.analyzedFor ?? ZERO_ADDRESS);
}

export function canSign(status: TradeFlowStatus, g: TradeGuards): boolean {
  return (
    status === "AWAITING_SIGNATURE" &&
    g.connected &&
    !g.quoteTokenMismatch &&
    g.previewVerified &&
    g.simulationReady &&
    !g.busy
  );
}

export function tradeView(status: TradeFlowStatus, g: TradeGuards): TradeView {
  const expired = status === "QUOTE_EXPIRED";
  const finished = status === "CONFIRMED" || status === "CONTRACT_REVERTED" || status === "USER_REJECTED";
  return {
    showApprove: status === "APPROVAL_REQUIRED",
    approveEnabled: status === "APPROVAL_REQUIRED" && g.connected && !g.quoteTokenMismatch && !g.busy,
    showSign: status === "AWAITING_SIGNATURE" || status === "REVALIDATING" || status === "SUBMITTED",
    signEnabled: canSign(status, g),
    recheckEnabled: (status === "REVALIDATING" || status === "AWAITING_SIGNATURE") && g.connected && !g.busy,
    showReanalyze: expired || finished,
  };
}

/** Issues a fresh analysis (same requestId) can fix. Chain and decision issues need the user, not a re-analysis. */
export function reanalysisCanFix(issues: readonly RevalidationIssue[], connected: boolean): boolean {
  if (issues.length === 0) return false;
  if (issues.includes("CHAIN_MISMATCH") || issues.includes("NOT_PROPOSED")) return false;
  if (issues.includes("ACCOUNT_CHANGED") && !connected) return false;
  return true;
}

export const REVALIDATION_MESSAGES: Readonly<Record<RevalidationIssue, string>> = {
  NOT_PROPOSED: "This analysis does not propose a trade.",
  ACCOUNT_CHANGED: "The connected wallet differs from the one this analysis was made for.",
  CHAIN_MISMATCH: "Your wallet is on a different network than the app.",
  ANALYSIS_EXPIRED: "The quote expired.",
  MARKET_DATA_STALE: "The market data is too old.",
};

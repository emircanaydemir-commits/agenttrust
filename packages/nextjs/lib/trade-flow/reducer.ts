import type { AnalysisResult, TradeResult } from "~~/lib/types";

export type TradeFlowStatus =
  | "IDLE"
  | "ANALYZING"
  | "NO_TRADE"
  | "PROPOSED"
  | "APPROVAL_REQUIRED"
  | "REVALIDATING"
  | "AWAITING_SIGNATURE"
  | "USER_REJECTED"
  | "SUBMITTED"
  | "CONFIRMED"
  | "CONTRACT_REVERTED"
  | "QUOTE_EXPIRED";

type TxHash = NonNullable<TradeResult["txHash"]>;

export type TradeFlowState = {
  status: TradeFlowStatus;
  analysis: AnalysisResult | null;
  requestId: AnalysisResult["requestId"] | null;
  marketWarningAcknowledged: boolean;
  txHash: TxHash | null;
  tradeResult: TradeResult | null;
  error: string | null;
};

export type TradeFlowEvent =
  | { type: "ANALYZE_REQUESTED" }
  | { type: "ANALYSIS_SUCCEEDED"; result: AnalysisResult }
  | { type: "ANALYSIS_FAILED"; error: string }
  | { type: "MARKET_WARNING_ACKNOWLEDGED"; acknowledged?: boolean }
  | { type: "CONTINUE"; allowanceEnough: boolean }
  | { type: "APPROVAL_CONFIRMED" }
  | { type: "REVALIDATION_OK" }
  | { type: "REVALIDATION_NEEDS_REANALYSIS" }
  | { type: "SIGNATURE_REJECTED" }
  | { type: "TX_SUBMITTED"; hash: TxHash }
  | { type: "TX_CONFIRMED"; result: TradeResult }
  | { type: "TX_REVERTED"; reason: string }
  | { type: "TICK"; now: number }
  | { type: "RESET" };

export const initialTradeFlowState: TradeFlowState = {
  status: "IDLE",
  analysis: null,
  requestId: null,
  marketWarningAcknowledged: false,
  txHash: null,
  tradeResult: null,
  error: null,
};

const expirableStatuses: ReadonlySet<TradeFlowStatus> = new Set([
  "PROPOSED",
  "APPROVAL_REQUIRED",
  "REVALIDATING",
  "AWAITING_SIGNATURE",
]);

function startAnalysis(state: TradeFlowState): TradeFlowState {
  return { ...initialTradeFlowState, status: "ANALYZING", requestId: state.requestId };
}

export function tradeFlowReducer(state: TradeFlowState, event: TradeFlowEvent): TradeFlowState {
  switch (event.type) {
    case "RESET":
      return initialTradeFlowState;
    case "ANALYZE_REQUESTED":
      return state.status === "IDLE" || state.status === "QUOTE_EXPIRED" ? startAnalysis(state) : state;
    case "ANALYSIS_SUCCEEDED": {
      if (state.status !== "ANALYZING" || (state.requestId !== null && event.result.requestId !== state.requestId)) {
        return state;
      }
      return {
        ...state,
        status: event.result.decision.decision,
        analysis: event.result,
        requestId: event.result.requestId,
        marketWarningAcknowledged: false,
        error: null,
      };
    }
    case "ANALYSIS_FAILED":
      return state.status === "ANALYZING" ? { ...state, status: "IDLE", error: event.error } : state;
    case "MARKET_WARNING_ACKNOWLEDGED":
      return state.status === "PROPOSED" && state.analysis?.decision.marketWarning
        ? { ...state, marketWarningAcknowledged: event.acknowledged ?? true }
        : state;
    case "CONTINUE":
      if (
        state.status !== "PROPOSED" ||
        !state.analysis ||
        (state.analysis.decision.marketWarning && !state.marketWarningAcknowledged)
      ) {
        return state;
      }
      return { ...state, status: event.allowanceEnough ? "REVALIDATING" : "APPROVAL_REQUIRED" };
    case "APPROVAL_CONFIRMED":
      return state.status === "APPROVAL_REQUIRED" ? { ...state, status: "REVALIDATING" } : state;
    case "REVALIDATION_OK":
      return state.status === "REVALIDATING" ? { ...state, status: "AWAITING_SIGNATURE" } : state;
    case "REVALIDATION_NEEDS_REANALYSIS":
      return state.status === "REVALIDATING" ? startAnalysis(state) : state;
    case "SIGNATURE_REJECTED":
      return state.status === "AWAITING_SIGNATURE"
        ? { ...state, status: "USER_REJECTED", tradeResult: { status: "USER_REJECTED" } }
        : state;
    case "TX_SUBMITTED":
      return state.status === "AWAITING_SIGNATURE" ? { ...state, status: "SUBMITTED", txHash: event.hash } : state;
    case "TX_CONFIRMED": {
      if (
        state.status !== "SUBMITTED" ||
        event.result.status !== "CONFIRMED" ||
        (event.result.txHash !== undefined && event.result.txHash !== state.txHash)
      ) {
        return state;
      }
      const txHash = state.txHash ?? undefined;
      return { ...state, status: "CONFIRMED", tradeResult: { ...event.result, txHash } };
    }
    case "TX_REVERTED":
      return state.status === "SUBMITTED"
        ? {
            ...state,
            status: "CONTRACT_REVERTED",
            tradeResult: { status: "CONTRACT_REVERTED", txHash: state.txHash ?? undefined, revertReason: event.reason },
            error: event.reason,
          }
        : state;
    case "TICK":
      return state.analysis && expirableStatuses.has(state.status) && event.now >= state.analysis.validUntilUnixSeconds
        ? { ...state, status: "QUOTE_EXPIRED", marketWarningAcknowledged: false }
        : state;
    default:
      return state;
  }
}

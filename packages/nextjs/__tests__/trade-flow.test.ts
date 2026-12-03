import { describe, expect, it } from "vitest";
import { defaultConditions, mockAnalysis } from "~~/lib/mock/analysis-fixtures";
import { type TradeFlowEvent, initialTradeFlowState, tradeFlowReducer } from "~~/lib/trade-flow/reducer";

const now = 1_800_000_000;
const hash = "0x01";
const requested = { type: "ANALYZE_REQUESTED" } as const;
const continueWithAllowance = { type: "CONTINUE", allowanceEnough: true } as const;
const revalidated = { type: "REVALIDATION_OK" } as const;
const acknowledged = { type: "MARKET_WARNING_ACKNOWLEDGED" } as const;
const submitted = { type: "TX_SUBMITTED", hash } as const;
const confirmed = { type: "TX_CONFIRMED", result: { status: "CONFIRMED", blockNumber: "123" } } as const;
const reverted = { type: "TX_REVERTED", reason: "InsufficientOutput" } as const;

function analysis(scenario: Parameters<typeof mockAnalysis>[0] = "proposed") {
  return mockAnalysis(scenario, defaultConditions, now);
}

function flow(...events: TradeFlowEvent[]) {
  return events.reduce(tradeFlowReducer, initialTradeFlowState);
}

function proposal(scenario: Parameters<typeof mockAnalysis>[0] = "proposed") {
  return { type: "ANALYSIS_SUCCEEDED", result: analysis(scenario) } as const;
}

describe("tradeFlowReducer", () => {
  it("starts analysis and stores the decision and request ID", () => {
    expect(flow(requested).status).toBe("ANALYZING");
    const result = analysis();
    expect(flow(requested, { type: "ANALYSIS_SUCCEEDED", result })).toMatchObject({
      status: "PROPOSED",
      analysis: result,
      requestId: result.requestId,
      marketWarningAcknowledged: false,
    });
  });

  it("terminates at NO_TRADE for a veto", () => {
    const state = flow(requested, proposal("cost-veto"));
    expect(state.status).toBe("NO_TRADE");
    expect(tradeFlowReducer(state, continueWithAllowance)).toBe(state);
    expect(tradeFlowReducer(state, requested)).toBe(state);
  });

  it("records analysis failures and clears the error when retrying", () => {
    const failed = flow(requested, { type: "ANALYSIS_FAILED", error: "Unavailable" });
    expect(failed).toMatchObject({ status: "IDLE", error: "Unavailable" });
    expect(tradeFlowReducer(failed, requested)).toMatchObject({ status: "ANALYZING", error: null });
  });

  it("requires Market acknowledgment and allows the user to clear it", () => {
    const state = flow(requested, proposal("market-warning"));
    expect(tradeFlowReducer(state, continueWithAllowance)).toBe(state);
    const accepted = tradeFlowReducer(state, acknowledged);
    expect(accepted.marketWarningAcknowledged).toBe(true);
    expect(tradeFlowReducer(accepted, continueWithAllowance).status).toBe("REVALIDATING");
    const cleared = tradeFlowReducer(accepted, { ...acknowledged, acknowledged: false });
    expect(tradeFlowReducer(cleared, continueWithAllowance)).toBe(cleared);
  });

  it("goes through approval when allowance is insufficient", () => {
    const approval = flow(requested, proposal(), { type: "CONTINUE", allowanceEnough: false });
    expect(approval.status).toBe("APPROVAL_REQUIRED");
    expect(tradeFlowReducer(approval, { type: "APPROVAL_CONFIRMED" }).status).toBe("REVALIDATING");
  });

  it("skips approval when allowance is sufficient and allows signing after revalidation", () => {
    const revalidating = flow(requested, proposal(), continueWithAllowance);
    expect(revalidating.status).toBe("REVALIDATING");
    expect(tradeFlowReducer(revalidating, revalidated).status).toBe("AWAITING_SIGNATURE");
  });

  it("retains the request ID but clears Market acknowledgment on reanalysis", () => {
    const result = analysis("market-warning");
    const reanalyzing = flow(requested, { type: "ANALYSIS_SUCCEEDED", result }, acknowledged, continueWithAllowance, {
      type: "REVALIDATION_NEEDS_REANALYSIS",
    });
    expect(reanalyzing).toMatchObject({
      status: "ANALYZING",
      requestId: result.requestId,
      marketWarningAcknowledged: false,
      analysis: null,
    });
    const stale = { ...result, requestId: "0x99" } as const;
    expect(tradeFlowReducer(reanalyzing, { type: "ANALYSIS_SUCCEEDED", result: stale })).toBe(reanalyzing);
    const updated = tradeFlowReducer(reanalyzing, {
      type: "ANALYSIS_SUCCEEDED",
      result: { ...result, analysisId: "fresh-analysis" },
    });
    expect(updated).toMatchObject({
      status: "PROPOSED",
      requestId: result.requestId,
      marketWarningAcknowledged: false,
    });
    expect(tradeFlowReducer(updated, continueWithAllowance)).toBe(updated);
  });

  it.each([
    [],
    [{ type: "CONTINUE", allowanceEnough: false }],
    [continueWithAllowance],
    [continueWithAllowance, revalidated],
  ] satisfies TradeFlowEvent[][])("expires a live quote exactly at the deadline (%j)", (...events) => {
    const result = analysis();
    const state = flow(requested, { type: "ANALYSIS_SUCCEEDED", result }, ...events);
    const deadline = result.validUntilUnixSeconds;
    expect(tradeFlowReducer(state, { type: "TICK", now: deadline - 1 })).toBe(state);
    const expired = tradeFlowReducer(state, { type: "TICK", now: deadline });
    expect(expired.status).toBe("QUOTE_EXPIRED");
    expect(tradeFlowReducer(expired, requested)).toMatchObject({ status: "ANALYZING", requestId: result.requestId });
  });

  it("ends signing when the user rejects the request", () => {
    expect(
      flow(requested, proposal(), continueWithAllowance, revalidated, { type: "SIGNATURE_REJECTED" }),
    ).toMatchObject({ status: "USER_REJECTED", txHash: null, tradeResult: { status: "USER_REJECTED" } });
  });

  it("stores submission and confirmation details", () => {
    const state = flow(requested, proposal(), continueWithAllowance, revalidated, submitted);
    expect(state).toMatchObject({ status: "SUBMITTED", txHash: hash });
    expect(tradeFlowReducer(state, confirmed)).toMatchObject({
      status: "CONFIRMED",
      txHash: hash,
      tradeResult: { status: "CONFIRMED", txHash: hash, blockNumber: "123" },
    });
    expect(tradeFlowReducer(state, { ...confirmed, result: { status: "CONFIRMED", txHash: "0x02" } })).toBe(state);
  });

  it("records a contract revert and keeps the submitted hash", () => {
    expect(flow(requested, proposal(), continueWithAllowance, revalidated, submitted, reverted)).toMatchObject({
      status: "CONTRACT_REVERTED",
      txHash: hash,
      error: "InsufficientOutput",
      tradeResult: { status: "CONTRACT_REVERTED", txHash: hash, revertReason: "InsufficientOutput" },
    });
  });

  it.each([[], [confirmed], [reverted]] satisfies TradeFlowEvent[][])(
    "ignores expiry once a transaction is submitted (%j)",
    (...events) => {
      const state = flow(requested, proposal(), continueWithAllowance, revalidated, submitted, ...events);
      expect(tradeFlowReducer(state, { type: "TICK", now: Number.MAX_SAFE_INTEGER })).toBe(state);
    },
  );

  it("ignores out-of-order events and resets to the initial state", () => {
    const state = flow(requested, proposal());
    for (const event of [
      requested,
      proposal(),
      confirmed,
      reverted,
      revalidated,
      submitted,
      { type: "APPROVAL_CONFIRMED" },
      { type: "SIGNATURE_REJECTED" },
    ] satisfies TradeFlowEvent[]) {
      expect(tradeFlowReducer(state, event)).toBe(state);
    }
    expect(tradeFlowReducer(state, { type: "RESET" })).toBe(initialTradeFlowState);
  });
});

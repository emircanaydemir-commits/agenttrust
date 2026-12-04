import { describe, expect, it } from "vitest";
import type { TradeFlowStatus } from "~~/lib/trade-flow/reducer";
import { type TradeGuards, canSign, reanalysisCanFix, tradeView } from "~~/lib/trade-flow/view";

const ready: TradeGuards = {
  connected: true,
  quoteTokenMismatch: false,
  previewVerified: true,
  simulationReady: true,
  busy: false,
};

const ALL: TradeFlowStatus[] = [
  "IDLE",
  "ANALYZING",
  "NO_TRADE",
  "PROPOSED",
  "APPROVAL_REQUIRED",
  "REVALIDATING",
  "AWAITING_SIGNATURE",
  "USER_REJECTED",
  "SUBMITTED",
  "CONFIRMED",
  "CONTRACT_REVERTED",
  "QUOTE_EXPIRED",
];

describe("canSign", () => {
  it("is true only in AWAITING_SIGNATURE with every guard satisfied", () => {
    for (const status of ALL) expect(canSign(status, ready)).toBe(status === "AWAITING_SIGNATURE");
  });

  it.each([
    ["not connected", { connected: false }],
    ["quote token mismatch", { quoteTokenMismatch: true }],
    ["previewMinOut not verified", { previewVerified: false }],
    ["simulation not ready", { simulationReady: false }],
    ["busy", { busy: true }],
  ] as const)("is false when %s", (_label, override) => {
    expect(canSign("AWAITING_SIGNATURE", { ...ready, ...override })).toBe(false);
  });
});

describe("tradeView", () => {
  it("disables every action in QUOTE_EXPIRED and offers a re-analysis", () => {
    const v = tradeView("QUOTE_EXPIRED", ready);
    expect(v).toMatchObject({ approveEnabled: false, signEnabled: false, recheckEnabled: false, showReanalyze: true });
    expect(v.showApprove).toBe(false);
  });

  it("shows only the approve action in APPROVAL_REQUIRED", () => {
    const v = tradeView("APPROVAL_REQUIRED", ready);
    expect(v.showApprove && v.approveEnabled).toBe(true);
    expect(v.signEnabled).toBe(false);
    expect(tradeView("APPROVAL_REQUIRED", { ...ready, busy: true }).approveEnabled).toBe(false);
  });

  it("keeps the sign button visible but disabled while revalidating", () => {
    const v = tradeView("REVALIDATING", ready);
    expect(v.showSign).toBe(true);
    expect(v.signEnabled).toBe(false);
    expect(v.recheckEnabled).toBe(true);
  });

  it("offers a re-analysis after a final state", () => {
    for (const s of ["CONFIRMED", "CONTRACT_REVERTED", "USER_REJECTED"] as const) {
      expect(tradeView(s, ready).showReanalyze).toBe(true);
      expect(tradeView(s, ready).signEnabled).toBe(false);
    }
  });
});

describe("reanalysisCanFix", () => {
  it("re-analyses for expiry, stale data and a changed (connected) account", () => {
    expect(reanalysisCanFix(["ANALYSIS_EXPIRED"], true)).toBe(true);
    expect(reanalysisCanFix(["MARKET_DATA_STALE", "ACCOUNT_CHANGED"], true)).toBe(true);
  });

  it("does not loop on issues a new analysis cannot fix", () => {
    expect(reanalysisCanFix([], true)).toBe(false);
    expect(reanalysisCanFix(["CHAIN_MISMATCH"], true)).toBe(false);
    expect(reanalysisCanFix(["NOT_PROPOSED"], true)).toBe(false);
    expect(reanalysisCanFix(["ACCOUNT_CHANGED"], false)).toBe(false);
  });
});

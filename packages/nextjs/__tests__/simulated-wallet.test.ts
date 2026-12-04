import { describe, expect, it } from "vitest";
import { revalidate } from "~~/lib/analysis/revalidate";
import { defaultConditions } from "~~/lib/mock/analysis-fixtures";
import {
  canSign,
  reanalysisCanFix,
  resolveTradeAnalyzedFor,
  runSimulatedAnalysis,
  walletAtAnalysis,
} from "~~/lib/trade-flow/view";

const T0 = 1_800_000_000;
const CHAIN_ID = 31337;
const WALLET_A = "0x1111111111111111111111111111111111111111" as const;
const WALLET_B = "0x2222222222222222222222222222222222222222" as const;
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as const;

const readyGuards = {
  connected: true,
  quoteTokenMismatch: false,
  previewVerified: true,
  simulationReady: true,
  busy: false,
};

describe("simulated analysis wallet pinning (T34b)", () => {
  it("normalizes connected wallet or falls back to zero address at analysis time", () => {
    expect(walletAtAnalysis(WALLET_A)).toBe(WALLET_A);
    expect(walletAtAnalysis(undefined)).toBe(ZERO_ADDRESS);
    expect(walletAtAnalysis("not-an-address")).toBe(ZERO_ADDRESS);
  });

  it("pins the connected wallet in runSimulatedAnalysis and forwards it to TradeActions", () => {
    const run = runSimulatedAnalysis("proposed", defaultConditions, WALLET_A, T0);
    // Home resolves TradeActions' analyzedFor prop through resolveTradeAnalyzedFor.
    const analyzedForProp = resolveTradeAnalyzedFor("proposed", ZERO_ADDRESS, run);
    expect(analyzedForProp).toBe(WALLET_A);

    // Same wallet can sign.
    const sameWalletCheck = revalidate(run.analysis, {
      account: WALLET_A,
      analyzedFor: analyzedForProp,
      chainId: CHAIN_ID,
      expectedChainId: CHAIN_ID,
      now: T0 + 10,
    });
    expect(sameWalletCheck).toEqual({ ok: true });
    expect(canSign("AWAITING_SIGNATURE", readyGuards) && sameWalletCheck.ok).toBe(true);

    // Switching to WALLET_B without re-running runSimulatedAnalysis keeps analyzedForProp pinned to WALLET_A.
    const switchedWalletCheck = revalidate(run.analysis, {
      account: WALLET_B,
      analyzedFor: analyzedForProp,
      chainId: CHAIN_ID,
      expectedChainId: CHAIN_ID,
      now: T0 + 10,
    });
    expect(switchedWalletCheck).toEqual({ ok: false, issues: ["ACCOUNT_CHANGED"] });
    expect(canSign("AWAITING_SIGNATURE", readyGuards) && switchedWalletCheck.ok).toBe(false);
  });

  it("blocks signing when a simulated analysis ran disconnected and a wallet connects later", () => {
    const run = runSimulatedAnalysis("proposed", defaultConditions, undefined, T0);
    const analyzedForProp = resolveTradeAnalyzedFor("proposed", WALLET_A, run);
    expect(analyzedForProp).toBe(ZERO_ADDRESS);

    const afterConnectCheck = revalidate(run.analysis, {
      account: WALLET_A,
      analyzedFor: analyzedForProp,
      chainId: CHAIN_ID,
      expectedChainId: CHAIN_ID,
      now: T0 + 10,
    });
    expect(afterConnectCheck).toEqual({ ok: false, issues: ["ACCOUNT_CHANGED"] });
    expect(canSign("AWAITING_SIGNATURE", readyGuards) && afterConnectCheck.ok).toBe(false);
  });

  it("preserves live analyzedFor separately and re-enables signing only after re-analysing for the new wallet", () => {
    const firstRun = runSimulatedAnalysis("proposed", defaultConditions, WALLET_A, T0);
    const pinnedA = resolveTradeAnalyzedFor("proposed", ZERO_ADDRESS, firstRun);

    // Live mode still resolves liveAnalyzedFor independently of simulated state.
    expect(resolveTradeAnalyzedFor("live", WALLET_B, firstRun)).toBe(WALLET_B);

    // Disconnecting cannot be fixed by re-analysis and blocks signing.
    const disconnected = revalidate(firstRun.analysis, {
      account: undefined,
      analyzedFor: pinnedA,
      chainId: CHAIN_ID,
      expectedChainId: CHAIN_ID,
      now: T0 + 10,
    });
    expect(disconnected).toEqual({ ok: false, issues: ["ACCOUNT_CHANGED"] });
    expect(reanalysisCanFix(disconnected.ok ? [] : disconnected.issues, false)).toBe(false);
    expect(canSign("AWAITING_SIGNATURE", { ...readyGuards, connected: false })).toBe(false);

    // Switching to WALLET_B can be fixed by re-running simulated analysis for WALLET_B.
    const switched = revalidate(firstRun.analysis, {
      account: WALLET_B,
      analyzedFor: pinnedA,
      chainId: CHAIN_ID,
      expectedChainId: CHAIN_ID,
      now: T0 + 10,
    });
    expect(switched).toEqual({ ok: false, issues: ["ACCOUNT_CHANGED"] });
    expect(reanalysisCanFix(switched.ok ? [] : switched.issues, true)).toBe(true);

    // Re-analysing pins the new run to WALLET_B and re-enables signing for WALLET_B (while blocking WALLET_A).
    const freshRun = runSimulatedAnalysis("proposed", defaultConditions, WALLET_B, T0 + 15);
    const pinnedB = resolveTradeAnalyzedFor("proposed", ZERO_ADDRESS, freshRun);
    expect(pinnedB).toBe(WALLET_B);

    const checkForB = revalidate(freshRun.analysis, {
      account: WALLET_B,
      analyzedFor: pinnedB,
      chainId: CHAIN_ID,
      expectedChainId: CHAIN_ID,
      now: T0 + 20,
    });
    expect(checkForB).toEqual({ ok: true });
    expect(canSign("AWAITING_SIGNATURE", readyGuards) && checkForB.ok).toBe(true);

    const checkForA = revalidate(freshRun.analysis, {
      account: WALLET_A,
      analyzedFor: pinnedB,
      chainId: CHAIN_ID,
      expectedChainId: CHAIN_ID,
      now: T0 + 20,
    });
    expect(checkForA).toEqual({ ok: false, issues: ["ACCOUNT_CHANGED"] });
    expect(canSign("AWAITING_SIGNATURE", readyGuards) && checkForA.ok).toBe(false);
  });
});

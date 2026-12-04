import { describe, expect, it } from "vitest";
import { revalidate } from "~~/lib/analysis/revalidate";
import { defaultConditions, mockAnalysis } from "~~/lib/mock/analysis-fixtures";
import { canSign, reanalysisCanFix, walletAtAnalysis } from "~~/lib/trade-flow/view";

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

  it("blocks signing with ACCOUNT_CHANGED when wallet changes after a simulated analysis", () => {
    const analysis = mockAnalysis("proposed", defaultConditions, T0);
    const analyzedFor = walletAtAnalysis(WALLET_A);

    // Same wallet can sign.
    const sameWalletCheck = revalidate(analysis, {
      account: WALLET_A,
      analyzedFor,
      chainId: CHAIN_ID,
      expectedChainId: CHAIN_ID,
      now: T0 + 10,
    });
    expect(sameWalletCheck).toEqual({ ok: true });
    expect(canSign("AWAITING_SIGNATURE", readyGuards) && sameWalletCheck.ok).toBe(true);

    // Switching to WALLET_B without re-analysing blocks signing (same behaviour as live mode).
    const switchedWalletCheck = revalidate(analysis, {
      account: WALLET_B,
      analyzedFor,
      chainId: CHAIN_ID,
      expectedChainId: CHAIN_ID,
      now: T0 + 10,
    });
    expect(switchedWalletCheck).toEqual({ ok: false, issues: ["ACCOUNT_CHANGED"] });
    expect(canSign("AWAITING_SIGNATURE", readyGuards) && switchedWalletCheck.ok).toBe(false);
  });

  it("blocks signing when a simulated analysis ran disconnected and a wallet connects later", () => {
    const analysis = mockAnalysis("proposed", defaultConditions, T0);
    const analyzedFor = walletAtAnalysis(undefined);

    const afterConnectCheck = revalidate(analysis, {
      account: WALLET_A,
      analyzedFor,
      chainId: CHAIN_ID,
      expectedChainId: CHAIN_ID,
      now: T0 + 10,
    });
    expect(afterConnectCheck).toEqual({ ok: false, issues: ["ACCOUNT_CHANGED"] });
    expect(canSign("AWAITING_SIGNATURE", readyGuards) && afterConnectCheck.ok).toBe(false);
  });

  it("allows signing again only after re-analysing for the newly connected wallet, and never when disconnected", () => {
    const firstAnalysis = mockAnalysis("proposed", defaultConditions, T0);
    const pinnedA = walletAtAnalysis(WALLET_A);

    // Disconnecting cannot be fixed by re-analysis and blocks signing.
    const disconnected = revalidate(firstAnalysis, {
      account: undefined,
      analyzedFor: pinnedA,
      chainId: CHAIN_ID,
      expectedChainId: CHAIN_ID,
      now: T0 + 10,
    });
    expect(disconnected).toEqual({ ok: false, issues: ["ACCOUNT_CHANGED"] });
    expect(reanalysisCanFix(disconnected.ok ? [] : disconnected.issues, false)).toBe(false);
    expect(canSign("AWAITING_SIGNATURE", { ...readyGuards, connected: false })).toBe(false);

    // Switching to WALLET_B can be fixed by re-analysing for WALLET_B.
    const switched = revalidate(firstAnalysis, {
      account: WALLET_B,
      analyzedFor: pinnedA,
      chainId: CHAIN_ID,
      expectedChainId: CHAIN_ID,
      now: T0 + 10,
    });
    expect(switched).toEqual({ ok: false, issues: ["ACCOUNT_CHANGED"] });
    expect(reanalysisCanFix(switched.ok ? [] : switched.issues, true)).toBe(true);

    // Re-analysing pins the new analysis to WALLET_B and re-enables signing for WALLET_B (while blocking WALLET_A).
    const freshAnalysis = mockAnalysis("proposed", defaultConditions, T0 + 15);
    const pinnedB = walletAtAnalysis(WALLET_B);

    const checkForB = revalidate(freshAnalysis, {
      account: WALLET_B,
      analyzedFor: pinnedB,
      chainId: CHAIN_ID,
      expectedChainId: CHAIN_ID,
      now: T0 + 20,
    });
    expect(checkForB).toEqual({ ok: true });
    expect(canSign("AWAITING_SIGNATURE", readyGuards) && checkForB.ok).toBe(true);

    const checkForA = revalidate(freshAnalysis, {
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

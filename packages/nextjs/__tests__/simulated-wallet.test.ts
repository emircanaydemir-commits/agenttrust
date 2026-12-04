import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { revalidate } from "~~/lib/analysis/revalidate";
import { defaultConditions, mockAnalysis } from "~~/lib/mock/analysis-fixtures";
import { canSign, walletAtAnalysis } from "~~/lib/trade-flow/view";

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

  it("passes the pinned analyzedFor state to TradeActions in app/page.tsx for simulated mode too", () => {
    const pageSource = readFileSync(path.resolve(__dirname, "../app/page.tsx"), "utf8");
    expect(pageSource).toContain("analyzedFor={analyzedFor}");
    expect(pageSource).not.toContain('source === "live" ? analyzedFor');
  });
});

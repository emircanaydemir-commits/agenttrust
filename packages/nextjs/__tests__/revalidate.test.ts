import { describe, expect, it } from "vitest";
import { type RevalidationContext, revalidate } from "~~/lib/analysis/revalidate";
import { MAX_MARKET_DATA_AGE_S, QUOTE_TTL_S } from "~~/lib/constants";
import { defaultConditions, mockAnalysis } from "~~/lib/mock/analysis-fixtures";
import type { AnalysisResult } from "~~/lib/types";

const T0 = 1_800_000_000; // analysis time
const USER = "0xAbCdEf0000000000000000000000000000001234" as const;
const ZERO = "0x0000000000000000000000000000000000000000" as const;
const SEPOLIA = 11155111;

const proposed = (): AnalysisResult => mockAnalysis("proposed", defaultConditions, T0);
const ctx = (over: Partial<RevalidationContext> = {}): RevalidationContext => ({
  account: USER,
  analyzedFor: USER,
  chainId: SEPOLIA,
  expectedChainId: SEPOLIA,
  now: T0 + 10,
  ...over,
});

describe("revalidate", () => {
  it("returns ok when everything is still valid", () => {
    expect(revalidate(proposed(), ctx())).toEqual({ ok: true });
  });

  describe("NOT_PROPOSED", () => {
    it("flags a NO_TRADE analysis", () => {
      const noTrade = mockAnalysis("cost-veto", defaultConditions, T0);
      expect(noTrade.decision.decision).toBe("NO_TRADE");
      expect(revalidate(noTrade, ctx())).toEqual({ ok: false, issues: ["NOT_PROPOSED"] });
    });

    it("flags PROPOSED without buyParams or minOuts", () => {
      expect(revalidate({ ...proposed(), buyParams: null }, ctx())).toEqual({ ok: false, issues: ["NOT_PROPOSED"] });
      expect(revalidate({ ...proposed(), minOuts: null }, ctx())).toEqual({ ok: false, issues: ["NOT_PROPOSED"] });
    });
  });

  describe("ACCOUNT_CHANGED", () => {
    it("flags a missing wallet", () => {
      expect(revalidate(proposed(), ctx({ account: undefined }))).toEqual({ ok: false, issues: ["ACCOUNT_CHANGED"] });
    });

    it("flags a different wallet", () => {
      const other = "0x0000000000000000000000000000000000009999" as const;
      expect(revalidate(proposed(), ctx({ account: other }))).toEqual({ ok: false, issues: ["ACCOUNT_CHANGED"] });
    });

    it("compares addresses case-insensitively", () => {
      expect(revalidate(proposed(), ctx({ account: USER.toLowerCase() as `0x${string}` }))).toEqual({ ok: true });
    });

    it("flags an analysis made without a wallet (zero address) once a wallet is connected", () => {
      expect(revalidate(proposed(), ctx({ analyzedFor: ZERO }))).toEqual({ ok: false, issues: ["ACCOUNT_CHANGED"] });
    });
  });

  describe("CHAIN_MISMATCH", () => {
    it("flags an unknown chain", () => {
      expect(revalidate(proposed(), ctx({ chainId: undefined }))).toEqual({ ok: false, issues: ["CHAIN_MISMATCH"] });
    });

    it("flags a different chain", () => {
      expect(revalidate(proposed(), ctx({ chainId: 1 }))).toEqual({ ok: false, issues: ["CHAIN_MISMATCH"] });
    });
  });

  describe("ANALYSIS_EXPIRED", () => {
    it("is valid one second before validUntil and expired exactly at validUntil", () => {
      const a = proposed();
      expect(a.validUntilUnixSeconds).toBe(T0 + QUOTE_TTL_S);
      expect(revalidate(a, ctx({ now: a.validUntilUnixSeconds - 1 }))).toEqual({ ok: true });
      expect(revalidate(a, ctx({ now: a.validUntilUnixSeconds }))).toEqual({ ok: false, issues: ["ANALYSIS_EXPIRED"] });
    });

    it("is expired exactly at buyParams.deadline even if validUntil is later", () => {
      const base = proposed();
      const a = { ...base, validUntilUnixSeconds: T0 + 500, buyParams: { ...base.buyParams!, deadline: T0 + 50 } };
      expect(revalidate(a, ctx({ now: T0 + 49 }))).toEqual({ ok: true });
      expect(revalidate(a, ctx({ now: T0 + 50 }))).toEqual({ ok: false, issues: ["ANALYSIS_EXPIRED"] });
    });
  });

  describe("MARKET_DATA_STALE", () => {
    it("flags missing market data", () => {
      expect(revalidate({ ...proposed(), market: null }, ctx())).toEqual({ ok: false, issues: ["MARKET_DATA_STALE"] });
    });

    it("accepts data exactly MAX_MARKET_DATA_AGE_S old and flags one second more", () => {
      const base = proposed();
      const long = {
        ...base,
        validUntilUnixSeconds: T0 + 10_000,
        buyParams: { ...base.buyParams!, deadline: T0 + 10_000 },
      };
      expect(revalidate(long, ctx({ now: T0 + MAX_MARKET_DATA_AGE_S }))).toEqual({ ok: true });
      expect(revalidate(long, ctx({ now: T0 + MAX_MARKET_DATA_AGE_S + 1 }))).toEqual({
        ok: false,
        issues: ["MARKET_DATA_STALE"],
      });
    });
  });

  it("lists every issue at once, in a fixed order", () => {
    const noTrade = { ...mockAnalysis("cost-veto", defaultConditions, T0), market: null };
    const result = revalidate(noTrade, ctx({ account: undefined, chainId: 1, now: T0 + 10_000 }));
    expect(result).toEqual({
      ok: false,
      issues: ["NOT_PROPOSED", "ACCOUNT_CHANGED", "CHAIN_MISMATCH", "ANALYSIS_EXPIRED", "MARKET_DATA_STALE"],
    });
  });

  it("never throws on malformed input", () => {
    const broken = {} as unknown as AnalysisResult;
    expect(() => revalidate(broken, ctx())).not.toThrow();
    expect(revalidate(broken, ctx()).ok).toBe(false);
    expect(() => revalidate(proposed(), {} as RevalidationContext)).not.toThrow();
    expect(revalidate(proposed(), { ...ctx(), now: Number.NaN }).ok).toBe(false);
  });
});

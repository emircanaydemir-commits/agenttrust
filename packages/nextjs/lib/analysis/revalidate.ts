import { MAX_MARKET_DATA_AGE_S } from "~~/lib/constants";
import type { AnalysisResult } from "~~/lib/types";

/**
 * T20: checks run right before signing (ARCHITECTURE.md 8.2, REVALIDATING).
 * Pure: no network, no React, time comes from ctx.now. Never throws.
 * Any issue means the caller re-runs the analysis with the same requestId instead of signing.
 */
export type RevalidationIssue =
  "NOT_PROPOSED" | "ACCOUNT_CHANGED" | "CHAIN_MISMATCH" | "ANALYSIS_EXPIRED" | "MARKET_DATA_STALE";
export interface RevalidationContext {
  account: `0x${string}` | undefined; // şu an bağlı cüzdan
  analyzedFor: `0x${string}`; // analiz hangi adresle yapıldı (cüzdansız analizde sıfır adres)
  chainId: number | undefined; // cüzdanın şu anki ağı
  expectedChainId: number; // uygulamanın hedef ağı
  now: number; // unix saniye
}
export type RevalidationResult = { ok: true } | { ok: false; issues: RevalidationIssue[] };

const isFiniteNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Issues are always reported in this fixed order. */
export function revalidate(analysis: AnalysisResult, ctx: RevalidationContext): RevalidationResult {
  const issues: RevalidationIssue[] = [];
  try {
    const now = ctx?.now;
    const nowOk = isFiniteNumber(now);

    // 1. Only a PROPOSED analysis with signable parameters can be signed.
    if (analysis?.decision?.decision !== "PROPOSED" || !analysis.buyParams || !analysis.minOuts) {
      issues.push("NOT_PROPOSED");
    }

    // 2. The connected wallet must be the address the analysis was made for (case-insensitive).
    const account = typeof ctx?.account === "string" ? ctx.account.toLowerCase() : undefined;
    const analyzedFor = typeof ctx?.analyzedFor === "string" ? ctx.analyzedFor.toLowerCase() : undefined;
    if (!account || !analyzedFor || account !== analyzedFor) {
      issues.push("ACCOUNT_CHANGED");
    }

    // 3. The wallet must be on the app's target network.
    if (!isFiniteNumber(ctx?.chainId) || ctx.chainId !== ctx.expectedChainId) {
      issues.push("CHAIN_MISMATCH");
    }

    // 4. Expired at exactly validUntil / deadline (now >= limit). Missing or invalid limits count as expired.
    const validUntil = analysis?.validUntilUnixSeconds;
    const deadline = analysis?.buyParams?.deadline;
    const expired =
      !nowOk ||
      !isFiniteNumber(validUntil) ||
      now >= validUntil ||
      (analysis?.buyParams != null && (!isFiniteNumber(deadline) || now >= deadline));
    if (expired) issues.push("ANALYSIS_EXPIRED");

    // 5. Market data older than MAX_MARKET_DATA_AGE_S (strictly greater) is stale; missing data is stale.
    const observedAt = analysis?.market?.observedAtUnixSeconds;
    if (!nowOk || !isFiniteNumber(observedAt) || now - observedAt > MAX_MARKET_DATA_AGE_S) {
      issues.push("MARKET_DATA_STALE");
    }
  } catch {
    // Defensive only: malformed input must never reach a signature.
    return { ok: false, issues: issues.length > 0 ? issues : ["NOT_PROPOSED"] };
  }
  return issues.length === 0 ? { ok: true } : { ok: false, issues };
}

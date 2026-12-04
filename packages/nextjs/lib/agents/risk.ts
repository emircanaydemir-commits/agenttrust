import { MAX_MARKET_DATA_AGE_S, RISK_RANGE_LIMIT_BPS } from "~~/lib/constants";
import { formatBps } from "~~/lib/format";
import type { AgentResult, MarketSnapshot, RiskProfile } from "~~/lib/types";

export function risk(snapshot: MarketSnapshot | null, profile: RiskProfile, now: number): AgentResult {
  const limitBps = RISK_RANGE_LIMIT_BPS[profile];
  const observedAtUnixSeconds = snapshot?.observedAtUnixSeconds ?? now;
  const base = { agent: "risk" as const, metrics: { limitBps }, observedAtUnixSeconds, vote: "NO" as const };
  const invalid = { ...base, reasonCode: "INVALID_DATA" as const, reasonFacts: ["Invalid 24h price range"] };

  if (!snapshot) {
    return { ...base, reasonCode: "MARKET_DATA_UNAVAILABLE", reasonFacts: ["No market data"] };
  }
  if (now - observedAtUnixSeconds > MAX_MARKET_DATA_AGE_S) {
    return { ...base, reasonCode: "STALE_MARKET_DATA", reasonFacts: ["Market data is stale"] };
  }
  if (
    !Number.isSafeInteger(now) ||
    !Number.isSafeInteger(observedAtUnixSeconds) ||
    observedAtUnixSeconds > now ||
    !Object.prototype.hasOwnProperty.call(RISK_RANGE_LIMIT_BPS, profile) ||
    !/^\d+$/.test(snapshot.low24hUsdX8) ||
    !/^\d+$/.test(snapshot.high24hUsdX8)
  ) {
    return invalid;
  }
  const low = BigInt(snapshot.low24hUsdX8);
  const high = BigInt(snapshot.high24hUsdX8);
  if (low === 0n || high < low) return invalid;

  const range24hBps = ((high - low) * 10_000n + low - 1n) / low;
  const withinLimit = range24hBps <= BigInt(limitBps);
  return {
    ...base,
    metrics: { limitBps, range24hBps: range24hBps.toString() },
    vote: withinLimit ? "YES" : "NO",
    reasonCode: withinLimit ? "OK" : "RISK_VETO",
    reasonFacts: [
      `24h range: ${formatBps(range24hBps.toString())}. ${profile[0].toUpperCase()}${profile.slice(1)} profile limit: ${formatBps(limitBps)}.`,
    ],
  };
}

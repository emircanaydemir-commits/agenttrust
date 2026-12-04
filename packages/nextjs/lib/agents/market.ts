import { MARKET_MAX_ABS_CHANGE_24H_BPS, MAX_MARKET_DATA_AGE_S } from "~~/lib/constants";
import { formatBps } from "~~/lib/format";
import type { AgentResult, MarketSnapshot } from "~~/lib/types";

const limitBps = MARKET_MAX_ABS_CHANGE_24H_BPS;

export function market(snapshot: MarketSnapshot | null, now: number): AgentResult {
  const observedAtUnixSeconds = snapshot?.observedAtUnixSeconds ?? now;
  const metrics = { limitBps, ...(snapshot && { change24hBps: snapshot.change24hBps }) };
  const base = { agent: "market" as const, metrics, observedAtUnixSeconds };

  if (!snapshot) {
    return { ...base, vote: "ABSTAIN", reasonCode: "MARKET_DATA_UNAVAILABLE", reasonFacts: ["No market data"] };
  }
  if (now - observedAtUnixSeconds > MAX_MARKET_DATA_AGE_S) {
    return { ...base, vote: "ABSTAIN", reasonCode: "STALE_MARKET_DATA", reasonFacts: ["Market data is stale"] };
  }
  if (
    !Number.isSafeInteger(now) ||
    !Number.isSafeInteger(observedAtUnixSeconds) ||
    observedAtUnixSeconds > now ||
    !Number.isSafeInteger(snapshot.change24hBps)
  ) {
    return { ...base, vote: "ABSTAIN", reasonCode: "INVALID_DATA", reasonFacts: ["Invalid market data"] };
  }
  const withinLimit = Math.abs(snapshot.change24hBps) <= limitBps;
  return {
    ...base,
    vote: withinLimit ? "YES" : "NO",
    reasonCode: "OK",
    reasonFacts: [`24h change: ${formatBps(snapshot.change24hBps)}. Allowed range: ±${formatBps(limitBps)}.`],
  };
}

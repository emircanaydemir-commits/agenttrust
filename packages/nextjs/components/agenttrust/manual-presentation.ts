import { BPS_DENOMINATOR, MAX_TWAP_PREMIUM_BPS } from "~~/lib/constants";
import { formatBps, formatUsdcPerEth } from "~~/lib/format";
import type { AnalysisResult, Decision, Vote } from "~~/lib/types";

function positivePrice(value?: string | number): bigint | null {
  if (value === undefined || !/^\d+$/.test(String(value))) return null;
  const price = BigInt(value);
  return price > 0n ? price : null;
}

export function comparePrices(quoteValue?: string, averageValue?: string | number) {
  const quote = positivePrice(quoteValue);
  const average = positivePrice(averageValue);
  const scale = BigInt(BPS_DENOMINATOR);
  const largest = quote && average && average > quote ? average : (quote ?? average);
  const barWidth = (price: bigint | null) => (price && largest ? Number((price * scale) / largest) / 100 : 0);
  return {
    quote,
    average,
    quoteWidth: barWidth(quote),
    averageWidth: barWidth(average),
    differenceBps: quote && average ? ((quote - average) * scale) / average : null,
  };
}

export function formatPriceDifference(bps: bigint): string {
  const magnitude = bps < 0n ? -bps : bps;
  const fraction = (magnitude % 100n).toString().padStart(2, "0").replace(/0+$/, "");
  const sign = bps > 0n ? "+" : bps < 0n ? "-" : "";
  return `${sign}${magnitude / 100n}${fraction ? `.${fraction}` : ""}%`;
}

export function costMetric(key: string, value: string | number) {
  switch (key) {
    case "maxTwapPremiumBps":
      return { label: "Limit", value: formatBps(value) };
    case "twapUsdcPerEthX6": {
      const price = positivePrice(value);
      return { label: "Pool average (30 min)", value: price ? formatUsdcPerEth(price) : "Unavailable" };
    }
    case "twapPremiumBps": {
      const bps = /^-?\d+$/.test(String(value)) ? BigInt(value) : null;
      return {
        label: bps !== null && bps < 0n ? "Below average" : "Above average",
        value: bps === null ? String(value) : formatPriceDifference(bps),
      };
    }
    case "twapWindowSeconds":
      return { label: "Window", value: `${Number(value) / 60} min` };
    default:
      return null;
  }
}

export function decisionTone(decision: Decision): "yes" | "no" {
  return decision === "PROPOSED" ? "yes" : "no";
}

export type GuardrailCheckStatus = "pass" | "fail" | "unavailable";

export interface GuardrailCheckRow {
  id: "market-change" | "risk-range" | "twap-premium" | "price-limit";
  label: string;
  detail: string;
  status: GuardrailCheckStatus;
  badge: "Pass" | "Blocked" | "Unavailable";
}

function statusFromVote(vote?: Vote): GuardrailCheckStatus {
  if (vote === "YES") return "pass";
  if (vote === "NO") return "fail";
  return "unavailable";
}

function badgeFromStatus(status: GuardrailCheckStatus): GuardrailCheckRow["badge"] {
  if (status === "pass") return "Pass";
  if (status === "fail") return "Blocked";
  return "Unavailable";
}

/**
 * Pure presentation summary of the four core guardrails shown inside PricePanel.
 * Uses only authoritative agent metrics, quote, and conditions already present on AnalysisResult.
 */
export function buildGuardrailChecks(result: AnalysisResult): GuardrailCheckRow[] {
  const marketAgent = result.agents.find(a => a.agent === "market");
  const riskAgent = result.agents.find(a => a.agent === "risk");
  const costAgent = result.agents.find(a => a.agent === "cost");

  const change24h = marketAgent?.metrics.change24hBps;
  const marketLimit = marketAgent?.metrics.limitBps;
  const marketStatus =
    change24h !== undefined && marketLimit !== undefined ? statusFromVote(marketAgent?.vote) : "unavailable";
  const marketRow: GuardrailCheckRow = {
    id: "market-change",
    label: "24h market change",
    detail:
      change24h !== undefined && marketLimit !== undefined
        ? `${formatBps(change24h)} (allowed ±${formatBps(marketLimit)})`
        : "Market data unavailable",
    status: marketStatus,
    badge: badgeFromStatus(marketStatus),
  };

  const range24h = riskAgent?.metrics.range24hBps;
  const riskLimit = riskAgent?.metrics.limitBps;
  const riskStatus =
    range24h !== undefined && riskLimit !== undefined ? statusFromVote(riskAgent?.vote) : "unavailable";
  const riskRow: GuardrailCheckRow = {
    id: "risk-range",
    label: "24h volatility (Risk)",
    detail:
      range24h !== undefined && riskLimit !== undefined
        ? `${formatBps(range24h)} (profile limit ${formatBps(riskLimit)})`
        : "Market data unavailable",
    status: riskStatus,
    badge: badgeFromStatus(riskStatus),
  };

  const rawTwapPremium = costAgent?.metrics.twapPremiumBps;
  const rawTwapLimit = costAgent?.metrics.maxTwapPremiumBps;
  const twapPremium =
    rawTwapPremium !== undefined && /^-?\d+$/.test(String(rawTwapPremium)) ? BigInt(rawTwapPremium) : null;
  const twapLimit =
    rawTwapLimit !== undefined && /^\d+$/.test(String(rawTwapLimit))
      ? BigInt(rawTwapLimit)
      : BigInt(MAX_TWAP_PREMIUM_BPS);
  const twapStatus: GuardrailCheckStatus =
    twapPremium === null ? "unavailable" : twapPremium <= twapLimit ? "pass" : "fail";
  const twapRow: GuardrailCheckRow = {
    id: "twap-premium",
    label: "30-min TWAP check",
    detail:
      twapPremium !== null
        ? `${formatPriceDifference(twapPremium)} vs average (limit +${formatBps(Number(twapLimit))})`
        : "30-minute pool average unavailable",
    status: twapStatus,
    badge: badgeFromStatus(twapStatus),
  };

  const quotedPrice = positivePrice(result.quote?.quotedUsdcPerEthX6);
  const maxPrice = positivePrice(result.conditions.maxUsdcPerEthX6);
  const priceStatus: GuardrailCheckStatus =
    quotedPrice !== null && maxPrice !== null ? (quotedPrice <= maxPrice ? "pass" : "fail") : "unavailable";
  const priceRow: GuardrailCheckRow = {
    id: "price-limit",
    label: "Your max price",
    detail:
      quotedPrice !== null && maxPrice !== null
        ? `Quote ${formatUsdcPerEth(quotedPrice)} vs limit ${formatUsdcPerEth(maxPrice)}`
        : "Uniswap quote unavailable",
    status: priceStatus,
    badge: badgeFromStatus(priceStatus),
  };

  return [marketRow, riskRow, twapRow, priceRow];
}

import { BPS_DENOMINATOR } from "~~/lib/constants";
import { formatBps, formatDecimal, formatUsdcPerEth } from "~~/lib/format";
import type { AgentName, AgentResult, Decision, ReasonCode } from "~~/lib/types";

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

// ── T56: rule check in the Manual decision panel ─────────────────────────────

/** Readable labels for decision reason codes. A code without a label is still shown raw, never hidden. */
export const reasonLabels: Partial<Record<ReasonCode, string>> = {
  RISK_VETO: "Risk veto",
  COST_VETO: "Cost veto",
  MARKET_REQUIRED: "Market approval required (autonomous)",
  STALE_MARKET_DATA: "Market data too old",
  MARKET_DATA_UNAVAILABLE: "No market data",
  STALE_QUOTE: "Quote too old",
  QUOTE_UNAVAILABLE: "No quote",
  INVALID_DATA: "Invalid data",
  MISSING_AGENT: "An agent did not vote",
  DUPLICATE_AGENT: "An agent voted twice",
};

export type RuleStatus = "passed" | "blocked" | "warning" | "no-data";

export interface RuleRow {
  id: "market" | "risk" | "twap" | "price";
  agent: AgentName;
  label: string;
  /** "−14.30% · limit ±5.00%"; "—" when a metric is missing. */
  detail: string;
  status: RuleStatus;
}

const NO_VALUE = "—";
const isInt = (v: unknown): v is string | number => v !== undefined && /^-?\d+$/.test(String(v));
const isUint = (v: unknown): v is string | number => v !== undefined && /^\d+$/.test(String(v));

/** Integer basis points as a percent with 2 decimals: -1430 -> "−14.30%", 1000 -> "10.00%". */
export function percent2(bps: string | number | bigint, signed = false): string {
  const value = BigInt(bps);
  const magnitude = value < 0n ? -value : value;
  const text = `${magnitude / 100n}.${(magnitude % 100n).toString().padStart(2, "0")}%`;
  if (value < 0n) return `−${text}`;
  return signed && value > 0n ? `+${text}` : text;
}

/** USDC/ETH price (6 decimals) with thousands separators and 2 decimals: "46,876.68". */
export function price2(x6: string | number | bigint): string {
  const [whole, fraction = ""] = formatDecimal(BigInt(x6), 6, 2).split(".");
  return `${whole}.${fraction.padEnd(2, "0")}`;
}

/** Reason codes of a real "no" on the rule itself; any other code on a NO vote means data was missing. */
const RULE_NO_CODES: readonly ReasonCode[] = ["OK", "RISK_VETO", "COST_VETO"];

/**
 * Status comes from the agent's vote and reason code, never from re-checking the numbers (T56).
 * YES -> passed; NO on the rule -> blocked; NO for missing/stale/invalid data, ABSTAIN, no agent or a
 * missing metric -> no data. This summary is shown on the Manual page only, where the Market agent's
 * rule never blocks a trade: a Market NO on the rule is always a "warning", also when Risk or Cost
 * ended the analysis in NO_TRADE. In a PROPOSED decision a Market ABSTAIN is the same warning.
 */
function statusFor(agent: AgentResult | undefined, hasData: boolean, decision?: Decision): RuleStatus {
  if (agent?.agent === "market" && decision === "PROPOSED" && agent.vote !== "YES") return "warning";
  if (!agent || agent.vote === "ABSTAIN" || !hasData) return "no-data";
  if (agent.vote === "YES") return "passed";
  if (!RULE_NO_CODES.includes(agent.reasonCode)) return "no-data";
  return agent.agent === "market" ? "warning" : "blocked";
}

/**
 * Four-line rule check for the Manual decision panel, read from result.agents[].metrics only.
 * The Cost agent reports one reason code (COST_VETO) for both of its checks, so its two rows follow the
 * Cost vote together: a Cost NO marks both "Pool average" and "Your max price" as blocked.
 */
export function ruleSummary(agents: AgentResult[], decision?: Decision): RuleRow[] {
  const by = (name: AgentName) => agents.find(a => a.agent === name);
  const market = by("market");
  const risk = by("risk");
  const cost = by("cost");
  const m = market?.metrics ?? {};
  const r = risk?.metrics ?? {};
  const c = cost?.metrics ?? {};

  const marketData = isInt(m.change24hBps) && isUint(m.limitBps);
  const riskData = isUint(r.range24hBps) && isUint(r.limitBps);
  const twapData = isInt(c.twapPremiumBps) && isUint(c.maxTwapPremiumBps);
  const priceData = isUint(c.quotedUsdcPerEthX6) && isUint(c.maxUsdcPerEthX6);
  const windowMin = isUint(c.twapWindowSeconds) ? Math.round(Number(c.twapWindowSeconds) / 60) : 30;

  let twapDetail = NO_VALUE;
  if (twapData) {
    const premium = BigInt(c.twapPremiumBps);
    const position = premium < 0n ? "below" : "above";
    twapDetail = `${percent2(premium, true)} ${position} average · limit ${percent2(c.maxTwapPremiumBps)}`;
  }

  return [
    {
      id: "market",
      agent: "market",
      label: "24h change",
      detail: marketData ? `${percent2(m.change24hBps, true)} · limit ±${percent2(m.limitBps)}` : NO_VALUE,
      status: statusFor(market, marketData, decision),
    },
    {
      id: "risk",
      agent: "risk",
      label: "24h range (risk)",
      detail: riskData ? `${percent2(r.range24hBps)} · profile limit ${percent2(r.limitBps)}` : NO_VALUE,
      status: statusFor(risk, riskData, decision),
    },
    {
      id: "twap",
      agent: "cost",
      label: `Pool average (${windowMin} min)`,
      detail: twapDetail,
      status: statusFor(cost, twapData, decision),
    },
    {
      id: "price",
      agent: "cost",
      label: "Your max price",
      detail: priceData
        ? `Quote ${price2(c.quotedUsdcPerEthX6)} · your max ${price2(c.maxUsdcPerEthX6)} USDC/ETH`
        : NO_VALUE,
      status: statusFor(cost, priceData, decision),
    },
  ];
}

/** "Blocked by: 24h range (risk), Your max price." or null when no row is blocked. */
export function blockedBySentence(rows: RuleRow[]): string | null {
  const blocked = rows.filter(row => row.status === "blocked").map(row => row.label);
  return blocked.length > 0 ? `Blocked by: ${blocked.join(", ")}.` : null;
}

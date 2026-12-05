import { BPS_DENOMINATOR } from "~~/lib/constants";
import { formatBps, formatUsdcPerEth } from "~~/lib/format";
import type { Decision } from "~~/lib/types";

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

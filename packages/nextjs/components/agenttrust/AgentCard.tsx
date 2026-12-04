import { formatBps, formatUsdcPerEth, formatWeth } from "~~/lib/format";
import type { AgentResult } from "~~/lib/types";

const names = { market: "Market", risk: "Risk", cost: "Cost" };
const voteClasses = { YES: "badge-success", NO: "badge-error", ABSTAIN: "badge-warning" };
const metricLabels = new Map([
  ["limitBps", "Limit"],
  ["change24hBps", "24h change"],
  ["range24hBps", "24h range"],
  ["maxUsdcPerEthX6", "Price limit"],
  ["quotedUsdcPerEthX6", "Quoted price"],
  ["quoteOutWethWei", "Quoted output"],
  ["priceFloorMinOutWethWei", "Price-floor minimum"],
  ["userApprovedMinOutWethWei", "User-approved minimum"],
]);

/** Display only: raw integer strings stay in the result; the exact raw value is kept in the tooltip. */
function formatMetric(key: string, value: string | number): string {
  try {
    if (key.endsWith("Bps")) return formatBps(value);
    if (key.endsWith("X6")) return formatUsdcPerEth(String(value));
    if (key.endsWith("WethWei")) return formatWeth(String(value));
  } catch {
    // Fall back to the raw value if it is not an integer string.
  }
  return String(value);
}

export function AgentCard({ result }: { result: AgentResult }) {
  return (
    <article className="card border border-base-300 bg-base-100">
      <div className="card-body gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="card-title">{names[result.agent]}</h3>
          <span className={`badge ${voteClasses[result.vote]}`}>{result.vote}</span>
        </div>
        <dl className="grid gap-2 text-sm">
          {Object.entries(result.metrics).map(([key, value]) => (
            <div key={key} className="flex flex-wrap justify-between gap-x-3 gap-y-1">
              <dt className="text-base-content/70">
                {result.agent === "risk" && key === "limitBps" ? "Profile limit" : (metricLabels.get(key) ?? key)}
              </dt>
              <dd className="break-all font-mono tabular-nums" title={String(value)}>
                {formatMetric(key, value)}
              </dd>
            </div>
          ))}
        </dl>
        <ul className="m-0 list-none space-y-1 p-0 text-sm">
          {result.reasonFacts.map(fact => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      </div>
    </article>
  );
}

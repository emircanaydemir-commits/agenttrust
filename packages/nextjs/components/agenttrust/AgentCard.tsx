import { costMetric } from "~~/components/agenttrust/manual-presentation";
import { formatBps, formatUsdcPerEth, formatWeth } from "~~/lib/format";
import type { AgentResult } from "~~/lib/types";

const names = { market: "Market", risk: "Risk", cost: "Cost" };
const voteClasses = {
  YES: "bg-vote-yes text-vote-yes-content",
  NO: "bg-vote-no text-vote-no-content",
  ABSTAIN: "bg-vote-abstain text-vote-abstain-content",
};
const agentPaths = {
  market: "M4 20V12h4v8m2 0V8h4v12m2 0V4h4v16",
  risk: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Zm-3-11 2 2 4-4",
  cost: "M4 6c0-5 16-5 16 0S4 11 4 6Zm0 0v12c0 5 16 5 16 0V6M4 12c0 5 16 5 16 0",
};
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
          <div className="flex items-center gap-3">
            <span className="rounded-xl bg-secondary p-2 text-secondary-content">
              <svg
                viewBox="0 0 24 24"
                className="size-6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d={agentPaths[result.agent]} />
              </svg>
            </span>
            <h3 className="m-0 text-lg font-semibold">{names[result.agent]}</h3>
          </div>
          <span className={`badge border-0 font-semibold ${voteClasses[result.vote]}`}>{result.vote}</span>
        </div>
        <ul className="m-0 list-none space-y-1 p-0 text-sm">
          {result.reasonFacts.map(fact => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
        <dl className="grid gap-2 border-t border-base-300 pt-3 text-sm">
          {Object.entries(result.metrics).map(([key, value]) => {
            const display = result.agent === "cost" ? costMetric(key, value) : null;
            const label =
              result.agent === "risk" && key === "limitBps" ? "Profile limit" : (metricLabels.get(key) ?? key);
            return (
              <div key={key} className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                <dt className="text-base-content/70">{display?.label ?? label}</dt>
                <dd className="break-all font-mono tabular-nums" title={String(value)}>
                  {display?.value ?? formatMetric(key, value)}
                </dd>
              </div>
            );
          })}
        </dl>
      </div>
    </article>
  );
}

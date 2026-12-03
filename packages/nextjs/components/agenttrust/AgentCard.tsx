import type { AgentResult } from "~~/lib/types";

const names = { market: "Market", risk: "Risk", cost: "Cost" };
const voteClasses = { YES: "badge-success", NO: "badge-error", ABSTAIN: "badge-warning" };

export function AgentCard({ result }: { result: AgentResult }) {
  return (
    <article className="card border border-base-300 bg-base-100">
      <div className="card-body gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="card-title">{names[result.agent]}</h3>
          <span className={`badge ${voteClasses[result.vote]}`}>{result.vote}</span>
        </div>
        <dl className="grid gap-2 text-sm">
          {Object.entries(result.metrics).map(([label, value]) => (
            <div key={label} className="flex flex-wrap justify-between gap-x-3 gap-y-1">
              <dt className="text-base-content/70">{label}</dt>
              <dd className="break-all font-mono tabular-nums">{value}</dd>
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

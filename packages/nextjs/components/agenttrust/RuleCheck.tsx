import { type RuleStatus, ruleSummary } from "~~/components/agenttrust/manual-presentation";
import type { AnalysisResult } from "~~/lib/types";

// Colour + symbol + text, so the status never depends on colour alone.
const STATUS_BADGE: Record<RuleStatus, { text: string; className: string }> = {
  passed: { text: "✓ Passed", className: "border-current/30 bg-vote-yes text-vote-yes-content" },
  blocked: { text: "✕ Blocked", className: "border-current/30 bg-vote-no text-vote-no-content" },
  warning: { text: "! Warning", className: "border-current/30 bg-vote-abstain text-vote-abstain-content" },
  "no-data": { text: "No data", className: "badge-ghost" },
};

/**
 * T56 / T59: which rule passed and which one blocked, with the agents' real numbers. Display only:
 * rows and badges come from ruleSummary(), i.e. from each agent's vote and reason code.
 * Shown under the price panel (T59).
 */
export function RuleCheck({ result }: { result: AnalysisResult }) {
  const rows = ruleSummary(result.agents, result.decision.decision);
  return (
    <section aria-label="Rule check" className="rounded-xl border border-base-300 bg-base-200 p-4">
      <h2 className="m-0 mb-3 text-sm font-semibold">Rule check</h2>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {rows.map(row => {
          const badge = STATUS_BADGE[row.status];
          return (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <div className="min-w-0">
                <span className="block text-sm font-medium">{row.label}</span>
                <span className="block break-words text-xs tabular-nums text-base-content/75">{row.detail}</span>
              </div>
              <span className={`badge badge-sm shrink-0 font-semibold ${badge.className}`}>{badge.text}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

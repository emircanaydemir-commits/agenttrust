import { MarketWarning } from "~~/components/agenttrust/MarketWarning";
import {
  blockedBySentence,
  decisionTone,
  reasonLabels,
  ruleSummary,
} from "~~/components/agenttrust/manual-presentation";
import type { AnalysisResult } from "~~/lib/types";

export function DecisionPanel({
  result,
  acknowledged,
  onAcknowledge,
  onContinue,
}: {
  result: AnalysisResult;
  acknowledged: boolean;
  onAcknowledge: (acknowledged: boolean) => void;
  onContinue: () => void;
}) {
  const { decision, reasonCodes, marketWarning } = result.decision;
  const proposed = decision === "PROPOSED";
  const tone = decisionTone(decision);
  const marketVote = result.agents.find(agent => agent.agent === "market")?.vote;
  const requiresAcknowledgment = marketWarning || marketVote === "NO" || marketVote === "ABSTAIN";
  const rules = ruleSummary(result.agents, decision);
  let summary = "The agents could not confirm a trade, so no trade will be made.";
  if (proposed) {
    summary = requiresAcknowledgment
      ? "Risk and Cost approved. Review the Market warning before continuing."
      : "All three agents agreed. You can review and sign.";
  } else {
    // NO TRADE: name the blocking rules when there are any (T56); otherwise keep the general sentence.
    summary =
      blockedBySentence(rules) ??
      (result.agents.some(agent => agent.vote === "NO")
        ? "At least one agent said no, so no trade will be made."
        : summary);
  }

  return (
    <section
      className={`card border shadow-sm ${tone === "yes" ? "border-vote-yes-content/25 bg-vote-yes text-vote-yes-content" : "border-vote-no-content/25 bg-vote-no text-vote-no-content"}`}
      aria-label="Decision"
      aria-live="polite"
    >
      <div className="card-body gap-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <svg
            viewBox="0 0 24 24"
            className="size-9 rounded-full bg-current/10 p-2"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={proposed ? "m5 12 4 4L19 6" : "m6 6 12 12M18 6 6 18"} />
          </svg>
          <div>
            <h2 className="m-0 text-sm font-medium">Decision</h2>
            <span className="text-2xl font-bold">{proposed ? "PROPOSED" : "NO TRADE"}</span>
          </div>
        </div>
        <p className="m-0 font-medium">{summary}</p>
        {result.explanation.text.trim() !== summary && <p className="whitespace-pre-line">{result.explanation.text}</p>}
        {reasonCodes.length > 0 && (
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {reasonCodes.map(code => (
              <li key={code} className="badge badge-outline">
                {reasonLabels[code] ?? code}
              </li>
            ))}
          </ul>
        )}
        {proposed && requiresAcknowledgment && (
          <MarketWarning acknowledged={acknowledged} onAcknowledge={onAcknowledge} />
        )}
        {proposed && (
          <button
            className="btn btn-primary self-start"
            type="button"
            disabled={requiresAcknowledgment && !acknowledged}
            onClick={onContinue}
          >
            Continue
          </button>
        )}
      </div>
    </section>
  );
}

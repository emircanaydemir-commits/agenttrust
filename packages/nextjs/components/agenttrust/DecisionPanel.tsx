import { MarketWarning } from "~~/components/agenttrust/MarketWarning";
import type { AnalysisResult, ReasonCode } from "~~/lib/types";

const reasonLabels: Partial<Record<ReasonCode, string>> = {
  RISK_VETO: "Risk veto",
  COST_VETO: "Cost veto",
};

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
  const marketVote = result.agents.find(agent => agent.agent === "market")?.vote;
  const requiresAcknowledgment = marketWarning || marketVote === "NO" || marketVote === "ABSTAIN";
  let summary = "The agents could not confirm a trade, so no trade will be made.";
  if (proposed) {
    summary = requiresAcknowledgment
      ? "Risk and Cost approved. Review the Market warning before continuing."
      : "All three agents agreed. You can review and sign.";
  } else if (result.agents.some(agent => agent.vote === "NO")) {
    summary = "At least one agent said no, so no trade will be made.";
  }

  return (
    <section className="card border border-base-300 bg-base-100" aria-label="Decision" aria-live="polite">
      <div className="card-body gap-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="card-title">Decision</h2>
          <span className={`badge ${proposed ? "badge-success" : "badge-error"}`}>{decision}</span>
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

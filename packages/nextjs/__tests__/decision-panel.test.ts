import { type ReactElement, createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { DecisionPanel } from "~~/components/agenttrust/DecisionPanel";
import { defaultConditions, mockAnalysis } from "~~/lib/mock/analysis-fixtures";

const { renderToStaticMarkup } = await vi.importActual<{ renderToStaticMarkup: (element: ReactElement) => string }>(
  "react-dom/server",
);

const summary = "Risk and Cost approved. Review the Market warning before continuing.";

function renderMarketWarning(explanation?: string) {
  const result = mockAnalysis("market-warning", defaultConditions, 1_800_000_000);
  if (explanation !== undefined) result.explanation.text = explanation;

  return renderToStaticMarkup(
    createElement(DecisionPanel, {
      result,
      acknowledged: false,
      onAcknowledge: () => {},
      onContinue: () => {},
    }),
  );
}

describe("DecisionPanel", () => {
  it("shows the Market warning summary once when the explanation repeats it", () => {
    const markup = renderMarketWarning();

    expect(markup.split(summary)).toHaveLength(2);
    expect(markup).toContain("I have read the Market warning");
  });

  it("keeps a distinct explanation alongside the summary", () => {
    const explanation = "Market flagged a sharp change in the last 24 hours.";
    const markup = renderMarketWarning(explanation);

    expect(markup.split(summary)).toHaveLength(2);
    expect(markup).toContain(explanation);
  });
});

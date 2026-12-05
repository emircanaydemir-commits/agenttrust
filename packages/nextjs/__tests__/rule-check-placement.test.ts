import { type ReactElement, createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { DecisionPanel } from "~~/components/agenttrust/DecisionPanel";
import { PricePanel } from "~~/components/agenttrust/PricePanel";
import { defaultConditions, mockAnalysis } from "~~/lib/mock/analysis-fixtures";

const { renderToStaticMarkup } = await vi.importActual<{ renderToStaticMarkup: (element: ReactElement) => string }>(
  "react-dom/server",
);

const NOW = 1_800_000_000;
const decision = (scenario: Parameters<typeof mockAnalysis>[0]) =>
  renderToStaticMarkup(
    createElement(DecisionPanel, {
      result: mockAnalysis(scenario, defaultConditions, NOW),
      acknowledged: false,
      onAcknowledge: () => {},
      onContinue: () => {},
    }),
  );

describe("Rule check placement (T59)", () => {
  it("is shown under the price panel once there is an analysis", () => {
    const markup = renderToStaticMarkup(
      createElement(PricePanel, { result: mockAnalysis("double-veto", defaultConditions, NOW), loading: false }),
    );
    expect(markup).toContain('aria-label="Rule check"');
    expect(markup).toContain("24h range (risk)");
    expect(markup).toContain("✕ Blocked");
    // Below the price figures.
    expect(markup.indexOf('aria-label="Rule check"')).toBeGreaterThan(markup.indexOf("Maximum price"));
  });

  it("is not shown before an analysis", () => {
    expect(renderToStaticMarkup(createElement(PricePanel, { result: null, loading: false }))).not.toContain(
      "Rule check",
    );
  });

  it("is no longer in the decision card, which keeps the decision, the 'Blocked by' sentence and the reasons", () => {
    const noTrade = decision("double-veto");
    expect(noTrade).not.toContain("Rule check");
    expect(noTrade).toContain("NO TRADE");
    expect(noTrade).toContain("Blocked by: 24h range (risk), Your max price.");
    expect(noTrade).toContain("Risk veto");

    const proposed = decision("proposed");
    expect(proposed).not.toContain("Rule check");
    expect(proposed).toContain("All three agents agreed. You can review and sign.");
  });
});

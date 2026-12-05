import { describe, expect, it } from "vitest";
import {
  buildGuardrailChecks,
  comparePrices,
  costMetric,
  decisionTone,
  formatPriceDifference,
} from "~~/components/agenttrust/manual-presentation";
import { defaultConditions, mockAnalysis } from "~~/lib/mock/analysis-fixtures";

describe("Manual price comparison", () => {
  it("scales both bars to the highest price in either direction", () => {
    expect(comparePrices("125", "100")).toMatchObject({ quoteWidth: 100, averageWidth: 80, differenceBps: 2500n });
    expect(comparePrices("80", "100")).toMatchObject({ quoteWidth: 80, averageWidth: 100, differenceBps: -2000n });
  });

  it("omits the difference when an observation is missing, invalid or zero", () => {
    expect(comparePrices("125", "0")).toMatchObject({ quoteWidth: 100, averageWidth: 0, differenceBps: null });
    expect(comparePrices(undefined, "bad")).toMatchObject({ quoteWidth: 0, averageWidth: 0, differenceBps: null });
  });

  it.each([
    [255n, "+2.55%"],
    [-10n, "-0.1%"],
    [0n, "0%"],
  ])("formats %s basis points", (bps, label) => {
    expect(formatPriceDifference(bps)).toBe(label);
  });
});

it("labels and formats the Cost agent's average-price metrics", () => {
  expect(costMetric("maxTwapPremiumBps", 200)).toEqual({ label: "Limit", value: "2%" });
  expect(costMetric("twapUsdcPerEthX6", "47000000000")).toEqual({
    label: "Pool average (30 min)",
    value: "47,000 USDC/ETH",
  });
  expect(costMetric("twapPremiumBps", 255)).toEqual({ label: "Above average", value: "+2.55%" });
  expect(costMetric("twapPremiumBps", -250)).toEqual({ label: "Below average", value: "-2.5%" });
  expect(costMetric("twapWindowSeconds", 1800)).toEqual({ label: "Window", value: "30 min" });
});

it("uses a separate tone for each decision", () => {
  expect(decisionTone("PROPOSED")).toBe("yes");
  expect(decisionTone("NO_TRADE")).toBe("no");
});

describe("buildGuardrailChecks", () => {
  it("marks passing and blocked checks accurately from authoritative agent results", () => {
    const base = mockAnalysis("cost-veto", defaultConditions, 1_800_000_000);
    const withTwap = {
      ...base,
      agents: base.agents.map(a =>
        a.agent === "cost" ? { ...a, metrics: { ...a.metrics, twapPremiumBps: 5, maxTwapPremiumBps: 200 } } : a,
      ),
    };
    const rows = buildGuardrailChecks(withTwap);
    expect(rows.map(r => [r.id, r.status, r.badge])).toEqual([
      ["market-change", "pass", "Pass"],
      ["risk-range", "pass", "Pass"],
      ["twap-premium", "pass", "Pass"],
      ["price-limit", "fail", "Blocked"],
    ]);
  });

  it("marks TWAP check as blocked when premium exceeds the 2% cap and unavailable when missing", () => {
    const proposed = mockAnalysis("proposed", defaultConditions, 1_800_000_000);
    const noTwapRows = buildGuardrailChecks(proposed);
    expect(noTwapRows.find(r => r.id === "twap-premium")).toMatchObject({
      status: "unavailable",
      badge: "Unavailable",
    });

    const overTwap = {
      ...proposed,
      agents: proposed.agents.map(a =>
        a.agent === "cost" ? { ...a, metrics: { ...a.metrics, twapPremiumBps: 250, maxTwapPremiumBps: 200 } } : a,
      ),
    };
    expect(buildGuardrailChecks(overTwap).find(r => r.id === "twap-premium")).toMatchObject({
      status: "fail",
      badge: "Blocked",
    });
  });
});

import { describe, expect, it } from "vitest";
import {
  comparePrices,
  costMetric,
  decisionTone,
  formatPriceDifference,
} from "~~/components/agenttrust/manual-presentation";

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

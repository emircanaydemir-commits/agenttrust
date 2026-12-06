import { describe, expect, it } from "vitest";
import {
  blockedBySentence,
  percent2,
  price2,
  reasonLabels,
  ruleSummary,
} from "~~/components/agenttrust/manual-presentation";
import { cost } from "~~/lib/agents/cost";
import { defaultConditions } from "~~/lib/mock/analysis-fixtures";
import { quotedUsdcPerEthX6 } from "~~/lib/pricing/math";
import type { AgentResult, Quote, ReasonCode, Vote } from "~~/lib/types";
import type { PoolTwap } from "~~/lib/uniswap/twap";

const NOW = 1_800_000_000;

function agents(
  over: {
    market?: Partial<AgentResult>;
    risk?: Partial<AgentResult>;
    cost?: Partial<AgentResult>;
  } = {},
): AgentResult[] {
  const base = (agent: AgentResult["agent"], vote: Vote, reasonCode: ReasonCode, metrics: AgentResult["metrics"]) => ({
    agent,
    vote,
    reasonCode,
    metrics,
    reasonFacts: [],
    observedAtUnixSeconds: NOW,
  });
  return [
    { ...base("market", "YES", "OK", { change24hBps: -120, limitBps: 500 }), ...over.market },
    { ...base("risk", "YES", "OK", { range24hBps: "460", limitBps: 1000 }), ...over.risk },
    {
      ...base("cost", "YES", "OK", {
        quotedUsdcPerEthX6: "46876680000",
        maxUsdcPerEthX6: "49500000000",
        twapUsdcPerEthX6: "46853250000",
        twapPremiumBps: 5,
        maxTwapPremiumBps: 200,
        twapWindowSeconds: 1800,
      }),
      ...over.cost,
    },
  ] as AgentResult[];
}

describe("formats", () => {
  it("percents with 2 decimals and a real minus sign", () => {
    expect(percent2(-1430, true)).toBe("−14.30%");
    expect(percent2(5, true)).toBe("+0.05%");
    expect(percent2(1000)).toBe("10.00%");
    expect(percent2(0, true)).toBe("0.00%");
  });

  it("prices with thousands separators and 2 decimals", () => {
    expect(price2("46876680000")).toBe("46,876.68");
    expect(price2("49500000000")).toBe("49,500.00");
  });
});

describe("ruleSummary", () => {
  it("three agents YES: all four rows passed, with the real numbers", () => {
    const rows = ruleSummary(agents(), "PROPOSED");
    expect(rows.map(r => r.status)).toEqual(["passed", "passed", "passed", "passed"]);
    expect(rows.map(r => [r.label, r.detail])).toEqual([
      ["24h change", "−1.20% · limit ±5.00%"],
      ["24h range (risk)", "4.60% · profile limit 10.00%"],
      ["Pool average (30 min)", "+0.05% above average · limit 2.00%"],
      ["Your max price", "Quote 46,876.68 · your max 49,500.00 USDC/ETH"],
    ]);
    expect(blockedBySentence(rows)).toBeNull();
  });

  it("risk NO: only the risk row is blocked and the sentence names it", () => {
    const rows = ruleSummary(
      agents({ risk: { vote: "NO", reasonCode: "RISK_VETO", metrics: { range24hBps: "2260", limitBps: 1000 } } }),
      "NO_TRADE",
    );
    expect(rows.map(r => r.status)).toEqual(["passed", "blocked", "passed", "passed"]);
    expect(rows[1].detail).toBe("22.60% · profile limit 10.00%");
    expect(blockedBySentence(rows)).toBe("Blocked by: 24h range (risk).");
  });

  it("market ABSTAIN or a missing metric: no data and a dash, never a made-up number", () => {
    const abstain = ruleSummary(
      agents({ market: { vote: "ABSTAIN", reasonCode: "MARKET_DATA_UNAVAILABLE", metrics: { limitBps: 500 } } }),
      "NO_TRADE",
    );
    expect(abstain[0]).toMatchObject({ status: "no-data", detail: "—" });

    const noTwap = ruleSummary(
      agents({ cost: { metrics: { quotedUsdcPerEthX6: "46876680000", maxUsdcPerEthX6: "49500000000" } } }),
      "PROPOSED",
    );
    expect(noTwap[2]).toMatchObject({ label: "Pool average (30 min)", status: "no-data", detail: "—" });
    expect(noTwap[3].status).toBe("passed");

    expect(ruleSummary([], "NO_TRADE").every(r => r.status === "no-data" && r.detail === "—")).toBe(true);
  });

  it("cost NO on price: 'Your max price' is blocked; both Cost rows follow the Cost vote (one reason code)", () => {
    const rows = ruleSummary(
      agents({
        cost: {
          vote: "NO",
          reasonCode: "COST_VETO",
          metrics: {
            quotedUsdcPerEthX6: "52000000000",
            maxUsdcPerEthX6: "49500000000",
            twapPremiumBps: 10,
            maxTwapPremiumBps: 200,
            twapWindowSeconds: 1800,
          },
        },
      }),
      "NO_TRADE",
    );
    expect(rows[3]).toMatchObject({ label: "Your max price", status: "blocked" });
    expect(rows[3].detail).toBe("Quote 52,000.00 · your max 49,500.00 USDC/ETH");
    expect(rows[2].status).toBe("blocked");
    expect(blockedBySentence(rows)).toBe("Blocked by: Pool average (30 min), Your max price.");
  });

  it("cost NO for missing data (no pool average) is no data, not a blocked price", () => {
    const rows = ruleSummary(
      agents({
        cost: {
          vote: "NO",
          reasonCode: "QUOTE_UNAVAILABLE",
          metrics: { quotedUsdcPerEthX6: "46876680000", maxUsdcPerEthX6: "49500000000", maxTwapPremiumBps: 200 },
        },
      }),
      "NO_TRADE",
    );
    expect(rows.slice(2).map(r => r.status)).toEqual(["no-data", "no-data"]);
    expect(blockedBySentence(rows)).toBeNull();
  });

  it("market NO next to a Risk veto: the NO_TRADE is blocked by Risk only, Market stays a warning", () => {
    const rows = ruleSummary(
      agents({
        market: { vote: "NO", metrics: { change24hBps: -706, limitBps: 500 } },
        risk: { vote: "NO", reasonCode: "RISK_VETO", metrics: { range24hBps: "1340", limitBps: 1000 } },
      }),
      "NO_TRADE",
    );
    expect(rows[0]).toMatchObject({ label: "24h change", status: "warning" });
    expect(rows[1]).toMatchObject({ label: "24h range (risk)", status: "blocked" });
    expect(blockedBySentence(rows)).toBe("Blocked by: 24h range (risk).");
  });

  it("market NO in a PROPOSED (manual) decision is a warning, not a block", () => {
    const rows = ruleSummary(
      agents({ market: { vote: "NO", metrics: { change24hBps: -1430, limitBps: 500 } } }),
      "PROPOSED",
    );
    expect(rows[0]).toMatchObject({ status: "warning", detail: "−14.30% · limit ±5.00%" });
    expect(blockedBySentence(rows)).toBeNull();
  });
});

// The three contradictions found while reviewing #75; here the badge always follows the agent.
describe("ruleSummary never contradicts the agents (#75 review cases)", () => {
  it("boundary: the real Cost agent says NO at ~2.005% above average; no row shows Pass for Cost", () => {
    const conditions = { ...defaultConditions, amountInUsdc6: "1000000", maxUsdcPerEthX6: "60000000000" };
    const quoteOut = 21_312_000_000_000n;
    const quoted = quotedUsdcPerEthX6(1_000_000n, quoteOut);
    const average = (quoted * 100_000n) / 102_005n; // about 200.5 bps under the quote
    const quote = {
      quoteId: "q",
      chainId: 11155111,
      amountInUsdc6: "1000000",
      quoteOutWethWei: quoteOut.toString(),
      quotedUsdcPerEthX6: quoted.toString(),
      quotedAtUnixSeconds: NOW - 1,
      quoteExpiresAtUnixSeconds: NOW + 60,
    } as unknown as Quote;
    const twap = {
      twapUsdcPerEthX6: average.toString(),
      windowSeconds: 1800,
      observedAtUnixSeconds: NOW - 1,
    } as unknown as PoolTwap;
    const costAgent = cost(quote, conditions, NOW, twap);
    expect(costAgent).toMatchObject({ vote: "NO", reasonCode: "COST_VETO" });
    expect(costAgent.metrics.twapPremiumBps).toBe(200); // the rounded display value looks "within 2%"

    const rows = ruleSummary(agents({ cost: costAgent }), "NO_TRADE");
    expect(rows.filter(r => r.agent === "cost").map(r => r.status)).toEqual(["blocked", "blocked"]);
    expect(rows.some(r => r.agent === "cost" && r.status === "passed")).toBe(false);
  });

  it.each(["STALE_QUOTE", "QUOTE_UNAVAILABLE", "INVALID_DATA"] as const)(
    "Cost NO with the data code %s shows No data, never Pass or Blocked",
    code => {
      const rows = ruleSummary(
        agents({
          cost: {
            vote: "NO",
            reasonCode: code,
            metrics: {
              quotedUsdcPerEthX6: "46876680000",
              maxUsdcPerEthX6: "49500000000",
              twapPremiumBps: 5,
              maxTwapPremiumBps: 200,
            },
          },
        }),
        "NO_TRADE",
      );
      expect(rows.filter(r => r.agent === "cost").map(r => r.status)).toEqual(["no-data", "no-data"]);
    },
  );

  it.each([
    ["NO", "OK", { change24hBps: -650, limitBps: 500 }],
    ["ABSTAIN", "MARKET_DATA_UNAVAILABLE", { limitBps: 500 }],
  ] as const)("Manual: Market %s with a PROPOSED decision is a Warning, not Blocked", (vote, reasonCode, metrics) => {
    const rows = ruleSummary(agents({ market: { vote, reasonCode, metrics } }), "PROPOSED");
    expect(rows[0].status).toBe("warning");
    expect(rows.slice(1).every(r => r.status === "passed")).toBe(true);
  });
});

describe("reasonLabels", () => {
  it("has a readable label for every non-OK reason code", () => {
    const codes: ReasonCode[] = [
      "RISK_VETO",
      "COST_VETO",
      "MARKET_REQUIRED",
      "STALE_MARKET_DATA",
      "STALE_QUOTE",
      "INVALID_DATA",
      "MISSING_AGENT",
      "DUPLICATE_AGENT",
      "QUOTE_UNAVAILABLE",
      "MARKET_DATA_UNAVAILABLE",
    ];
    for (const code of codes) expect(reasonLabels[code], code).toBeTruthy();
  });
});

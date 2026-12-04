import { BPS_DENOMINATOR, MARKET_MAX_ABS_CHANGE_24H_BPS, QUOTE_TTL_S, RISK_RANGE_LIMIT_BPS } from "~~/lib/constants";
import { newRequestId } from "~~/lib/ids";
import { computeMinOuts, priceFloorMinOut, quotedUsdcPerEthX6 } from "~~/lib/pricing/math";
import type { AgentResult, AnalysisResult, ReasonCode, UserConditions } from "~~/lib/types";

export const defaultConditions: UserConditions = {
  amountInUsdc6: "100000000",
  maxUsdcPerEthX6: "3200000000",
  riskProfile: "medium",
  maxSlippageBps: 50,
};

export const analysisScenarios = [
  { id: "proposed", label: "All agents approve" },
  { id: "market-warning", label: "Market warning" },
  { id: "cost-veto", label: "Cost veto" },
  { id: "double-veto", label: "Risk and Cost veto" },
] as const;

type Scenario = (typeof analysisScenarios)[number]["id"];

export function mockAnalysis(scenario: Scenario, conditions: UserConditions, now: number): AnalysisResult {
  const marketWarning = scenario === "market-warning";
  const riskVeto = scenario === "double-veto";
  const costVeto = scenario === "cost-veto" || riskVeto;
  const reasons: ReasonCode[] = [];
  if (riskVeto) reasons.push("RISK_VETO");
  if (costVeto) reasons.push("COST_VETO");

  const amount = BigInt(conditions.amountInUsdc6);
  const maxPrice = BigInt(conditions.maxUsdcPerEthX6);
  const priceFloor = priceFloorMinOut(amount, maxPrice);
  const quoteOut = costVeto ? priceFloor / 2n || 1n : priceFloor;
  const quotedPrice = quotedUsdcPerEthX6(amount, quoteOut);
  const minOuts = computeMinOuts(amount, maxPrice, quoteOut, conditions.maxSlippageBps);
  const deadline = now + QUOTE_TTL_S;
  const riskLimit = RISK_RANGE_LIMIT_BPS[conditions.riskProfile];
  const marketChange = marketWarning ? -650 : 120;
  const range = riskVeto ? riskLimit + 200 : 460;
  const marketPrice = 3080n * 100_000_000n;
  const highPrice = marketPrice + (marketPrice * BigInt(range)) / BigInt(BPS_DENOMINATOR);

  const agents: AgentResult[] = [
    {
      agent: "market",
      vote: marketWarning ? "NO" : "YES",
      reasonCode: "OK",
      reasonFacts: [
        `24-hour change was ${marketChange} BPS. Allowed absolute change is ${MARKET_MAX_ABS_CHANGE_24H_BPS} BPS.`,
      ],
      metrics: { change24hBps: marketChange, limitBps: MARKET_MAX_ABS_CHANGE_24H_BPS },
      observedAtUnixSeconds: now,
    },
    {
      agent: "risk",
      vote: riskVeto ? "NO" : "YES",
      reasonCode: riskVeto ? "RISK_VETO" : "OK",
      reasonFacts: [`The 24-hour range is ${range} BPS. The selected profile allows up to ${riskLimit} BPS.`],
      metrics: { range24hBps: range.toString(), limitBps: riskLimit },
      observedAtUnixSeconds: now,
    },
    {
      agent: "cost",
      vote: costVeto ? "NO" : "YES",
      reasonCode: costVeto ? "COST_VETO" : "OK",
      reasonFacts: [
        costVeto ? "The simulated quote fails the price limit." : "The simulated quote satisfies the price limit.",
      ],
      metrics: {
        quotedUsdcPerEthX6: quotedPrice.toString(),
        maxUsdcPerEthX6: conditions.maxUsdcPerEthX6,
        quoteOutWethWei: quoteOut.toString(),
        priceFloorMinOutWethWei: minOuts.priceFloorMinOutWethWei,
        userApprovedMinOutWethWei: minOuts.userApprovedMinOutWethWei,
      },
      observedAtUnixSeconds: now,
    },
  ];

  // Fresh bytes32 per simulated analysis, like the live server: TradeVault rejects a reused requestId
  // (RequestAlreadyExecuted), so a fixed value blocked a second simulated trade on the same chain.
  const requestId = newRequestId();
  return {
    requestId,
    analysisId: `mock-${scenario}-${now}`,
    mode: "manual",
    conditions,
    market: {
      source: "mock",
      priceUsdX8: marketPrice.toString(),
      change24hBps: marketChange,
      high24hUsdX8: highPrice.toString(),
      low24hUsdX8: marketPrice.toString(),
      observedAtUnixSeconds: now,
      receivedAtUnixSeconds: now,
    },
    quote: {
      quoteId: `mock-${scenario}`,
      chainId: 31337,
      tokenIn: "0x0000000000000000000000000000000000000000",
      tokenOut: "0x0000000000000000000000000000000000000000",
      poolFee: 0,
      amountInUsdc6: conditions.amountInUsdc6,
      quoteOutWethWei: quoteOut.toString(),
      quotedUsdcPerEthX6: quotedPrice.toString(),
      quotedAtUnixSeconds: now,
      quoteExpiresAtUnixSeconds: deadline,
    },
    agents,
    decision: {
      decision: reasons.length ? "NO_TRADE" : "PROPOSED",
      reasonCodes: reasons,
      marketWarning,
      yesCount: agents.filter(agent => agent.vote === "YES").length,
      noCount: agents.filter(agent => agent.vote === "NO").length,
      abstainCount: 0,
    },
    explanation: {
      source: "template",
      text: riskVeto
        ? "Risk and Cost both vetoed this simulated trade."
        : costVeto
          ? "Cost vetoed this simulated trade."
          : marketWarning
            ? "Risk and Cost approved. Review the Market warning before continuing."
            : "The simulated trade meets the analysis conditions.",
    },
    buyParams: reasons.length
      ? null
      : {
          requestId,
          amountIn: conditions.amountInUsdc6,
          maxUsdcPerEthX6: conditions.maxUsdcPerEthX6,
          quoteOut: quoteOut.toString(),
          maxSlippageBps: conditions.maxSlippageBps,
          deadline,
        },
    minOuts: reasons.length ? null : minOuts,
    validUntilUnixSeconds: deadline,
    createdAtUnixSeconds: now,
  };
}

export const analysisFixtures = analysisScenarios.map(({ id }) => mockAnalysis(id, defaultConditions, 1_800_000_000));

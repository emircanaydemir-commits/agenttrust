import type { AgentResult, DecisionResult, MarketSnapshot, Mode, Quote, ReasonCode } from "~~/lib/types";

/**
 * Template explanations (ARCHITECTURE.md 7.6). This is the default explanation.
 * Text only: it never changes the decision or any number. Built from the decision, reason codes
 * and the agents' reasonFacts, so every sentence is backed by a computed value.
 */

export const REASON_TEXT: Readonly<Record<ReasonCode, string>> = {
  RISK_VETO: "The Risk agent did not approve.",
  COST_VETO: "The Cost agent did not approve.",
  MARKET_REQUIRED: "Autonomous mode needs the Market agent's approval, and it did not approve.",
  STALE_MARKET_DATA: "Market data is older than 10 minutes, so it cannot be used.",
  STALE_QUOTE: "The Uniswap quote has expired.",
  INVALID_DATA: "Some market or quote data was invalid.",
  MISSING_AGENT: "An agent result is missing.",
  DUPLICATE_AGENT: "An agent result was reported twice.",
  QUOTE_UNAVAILABLE: "A Uniswap quote could not be fetched.",
  MARKET_DATA_UNAVAILABLE: "Market data could not be fetched.",
  OK: "All checks passed.",
};

const AGENT_LABEL = { market: "Market", risk: "Risk", cost: "Cost" } as const;

function agentLine(agent: AgentResult): string {
  const facts = agent.reasonFacts.length > 0 ? ` ${agent.reasonFacts.join(" ")}` : "";
  return `${AGENT_LABEL[agent.agent]}: ${agent.vote}.${facts}`;
}

export interface ExplanationInput {
  decision: DecisionResult;
  agents: AgentResult[];
  mode: Mode;
  quote: Quote | null;
  market?: MarketSnapshot | null;
}

export function buildTemplateExplanation({ decision, agents, mode, quote, market }: ExplanationInput): string {
  const lines: string[] = [];

  if (decision.decision === "PROPOSED") {
    lines.push(
      mode === "autonomous"
        ? "Trade proposed: Market, Risk and Cost all approved."
        : "Trade proposed: Risk and Cost approved. Review the details and sign only if you agree.",
    );
    if (decision.marketWarning) {
      lines.push(
        "Warning: the Market agent did not approve (the 24h move is outside its range or data was missing). You must acknowledge this before signing.",
      );
    }
  } else {
    lines.push("No trade. " + decision.reasonCodes.map(code => REASON_TEXT[code] ?? code).join(" "));
  }

  lines.push(...agents.map(agentLine));

  if (quote?.quoteId.startsWith("mock-") || market?.source === "mock") {
    lines.push("Simulated data: market data or the quote comes from a local mock, not from a live source.");
  }
  lines.push("Demo only. This is not investment advice.");

  return lines.join("\n");
}

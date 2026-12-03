import type { AgentName, AgentResult, DecisionResult, Mode, ReasonCode } from "~~/lib/types";

/**
 * Rule-based decision engine (ARCHITECTURE.md 7.5). The ONLY place a trade decision is made.
 *
 * - PROPOSED requires Risk YES AND Cost YES. "2 of 3 YES" is NOT a rule.
 * - Manual mode: Market NO/ABSTAIN still allows PROPOSED, with marketWarning = true.
 * - Autonomous mode: Market YES is also required (MARKET_REQUIRED).
 * - Any data issue, a missing or a duplicate agent -> NO_TRADE. When in doubt -> NO_TRADE.
 *
 * Pure function: no I/O, never throws, same input -> same output.
 */

const AGENT_NAMES: readonly AgentName[] = ["market", "risk", "cost"];
const DATA_ISSUE_CODES: readonly ReasonCode[] = [
  "MARKET_DATA_UNAVAILABLE",
  "STALE_MARKET_DATA",
  "QUOTE_UNAVAILABLE",
  "STALE_QUOTE",
  "INVALID_DATA",
];

export interface DecideOptions {
  mode: Mode;
  dataIssues: ReasonCode[];
}

export function decide(agents: AgentResult[], opts: DecideOptions): DecisionResult {
  const list = Array.isArray(agents) ? agents : [];
  const reasonCodes: ReasonCode[] = [];
  const add = (code: ReasonCode) => {
    if (!reasonCodes.includes(code)) reasonCodes.push(code);
  };

  // 0. Data and quote validity is decided here: positive votes never override a data issue.
  //    A malformed issue list ("OK", an unknown code, not an array) is itself a data problem -> INVALID_DATA.
  if (!Array.isArray(opts?.dataIssues)) add("INVALID_DATA");
  else for (const issue of opts.dataIssues) add(DATA_ISSUE_CODES.includes(issue) ? issue : "INVALID_DATA");

  // 1. Exactly three agents, one of each name.
  const byName = new Map<AgentName, AgentResult>();
  let hasDuplicate = false;
  let hasUnknown = false;
  for (const agent of list) {
    const name = agent?.agent;
    if (!AGENT_NAMES.includes(name)) {
      hasUnknown = true;
      continue;
    }
    if (byName.has(name)) hasDuplicate = true;
    else byName.set(name, agent);
  }
  if (hasUnknown || byName.size !== AGENT_NAMES.length) add("MISSING_AGENT");
  if (hasDuplicate) add("DUPLICATE_AGENT");

  const counts = countVotes(list);
  const market = byName.get("market");
  const risk = byName.get("risk");
  const cost = byName.get("cost");

  if (!market || !risk || !cost || hasDuplicate || hasUnknown) {
    return { decision: "NO_TRADE", reasonCodes, marketWarning: false, ...counts };
  }

  // 2-4. Vetoes. ABSTAIN counts as a veto for Risk and Cost.
  if (risk.vote !== "YES") add("RISK_VETO");
  if (cost.vote !== "YES") add("COST_VETO");
  const autonomous = opts?.mode === "autonomous";
  if (autonomous && market.vote !== "YES") add("MARKET_REQUIRED");

  // 5. Any reason -> NO_TRADE, with all reasons together.
  if (reasonCodes.length > 0) {
    return { decision: "NO_TRADE", reasonCodes, marketWarning: false, ...counts };
  }

  // 6. PROPOSED. Only manual mode can reach here with a non-YES Market vote.
  return { decision: "PROPOSED", reasonCodes, marketWarning: market.vote !== "YES", ...counts };
}

function countVotes(agents: AgentResult[]) {
  let yesCount = 0;
  let noCount = 0;
  let abstainCount = 0;
  for (const agent of agents) {
    if (agent?.vote === "YES") yesCount++;
    else if (agent?.vote === "NO") noCount++;
    else if (agent?.vote === "ABSTAIN") abstainCount++;
  }
  return { yesCount, noCount, abstainCount };
}

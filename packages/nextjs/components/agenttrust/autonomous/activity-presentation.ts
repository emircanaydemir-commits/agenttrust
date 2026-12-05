import type { AutonomousLogEntry, AutonomousLogStatus } from "~~/lib/autonomous/types";
import type { Vote } from "~~/lib/types";

/**
 * Pure presentation helpers for ActivityLog (B5).
 * Formats newline-separated explanation text into a scannable summary + per-agent rows and
 * avoids duplicate badges such as "NO_TRADE NO_TRADE". Does not alter any decision or data.
 */

export interface AgentSummaryLine {
  agent: "Market" | "Risk" | "Cost";
  vote: Vote;
  reason: string;
}

export interface FormattedActivityMessage {
  summary: string;
  agentLines: AgentSummaryLine[];
  notes: string[];
}

export interface ActivityStatusBadge {
  label: string;
  tone: "outline" | AutonomousLogStatus;
}

const AGENT_LINE_RE = /^(Market|Risk|Cost):\s*(YES|NO|ABSTAIN)\.?\s*(.*)$/;
const BOILERPLATE_LINE = "Demo only. This is not investment advice.";

/** Splits an activity log message into a top summary, per-agent vote/reason lines, and extra notes. */
export function formatActivityMessage(message: string): FormattedActivityMessage {
  const normalized = message
    .replace(/\r\n/g, "\n")
    .replace(/\s+(?=(?:Market|Risk|Cost):\s*(?:YES|NO|ABSTAIN)\b)/g, "\n")
    .replace(/\s+(?=Simulated data:|Demo only\. This is not investment advice\.)/g, "\n");

  const lines = normalized
    .split("\n")
    .map(line => line.trim())
    .filter(Boolean);

  let summary = "";
  const agentLines: AgentSummaryLine[] = [];
  const notes: string[] = [];

  for (const line of lines) {
    if (line === BOILERPLATE_LINE) continue;

    const match = AGENT_LINE_RE.exec(line);
    if (match) {
      agentLines.push({
        agent: match[1] as AgentSummaryLine["agent"],
        vote: match[2] as Vote,
        reason: match[3].trim(),
      });
      continue;
    }

    if (!summary) {
      summary = line;
    } else {
      notes.push(line);
    }
  }

  return {
    summary: summary || message.trim(),
    agentLines,
    notes,
  };
}

/**
 * Builds status badges for a log row without repeating identical decision/status values
 * (for example, decision="NO_TRADE" + status="NO_TRADE" renders one badge instead of two).
 */
export function activityStatusBadges(entry: Pick<AutonomousLogEntry, "decision" | "status">): ActivityStatusBadge[] {
  if (!entry.decision || entry.decision === entry.status) {
    return [{ label: entry.status, tone: entry.status }];
  }
  return [
    { label: `Decision: ${entry.decision}`, tone: "outline" },
    { label: entry.status, tone: entry.status },
  ];
}

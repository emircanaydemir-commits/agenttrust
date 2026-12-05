import { describe, expect, it } from "vitest";
import {
  activityLogEntryKey,
  explorerTxUrl,
  parseAutonomousLog,
  shouldUseFixture,
} from "~~/components/agenttrust/autonomous/ActivityLog";
import {
  activityStatusBadges,
  formatActivityMessage,
  resolveActivityAgentRows,
} from "~~/components/agenttrust/autonomous/activity-presentation";
import { autonomousLogFixture } from "~~/lib/mock/autonomous-log-fixtures";

const HASH = `0x${"ab".repeat(32)}`;

describe("parseAutonomousLog", () => {
  it("accepts the fixture and keeps newest first", () => {
    const now = 1_800_000_000;
    const parsed = parseAutonomousLog(autonomousLogFixture(now));
    expect(parsed).not.toBeNull();
    expect(parsed!.length).toBeGreaterThan(0);
    for (let i = 1; i < parsed!.length; i++) expect(parsed![i - 1].at).toBeGreaterThanOrEqual(parsed![i].at);
    expect(new Set(parsed!.map(e => e.status))).toEqual(
      new Set(["NO_TRADE", "SIMULATION_FAILED", "SUBMITTED", "CONFIRMED", "REVERTED", "ERROR"]),
    );
  });

  it("sorts unsorted entries newest first", () => {
    const { entries } = autonomousLogFixture(1_800_000_000);
    const parsed = parseAutonomousLog({ entries: [...entries].reverse() });
    expect(parsed!.map(e => e.at)).toEqual(entries.map(e => e.at));
  });

  it("rejects malformed bodies", () => {
    expect(parseAutonomousLog(null)).toBeNull();
    expect(parseAutonomousLog({})).toBeNull();
    expect(parseAutonomousLog({ entries: [{ at: 1 }] })).toBeNull();
    const [first] = autonomousLogFixture(1_800_000_000).entries;
    expect(parseAutonomousLog({ entries: [{ ...first, status: "DONE" }] })).toBeNull();
    expect(parseAutonomousLog({ entries: [{ ...first, amountInUsdc6: "1.5" }] })).toBeNull();
  });
});

describe("explorerTxUrl", () => {
  it("links only full-length hashes on Sepolia", () => {
    expect(explorerTxUrl(11155111, HASH)).toBe(`https://sepolia.etherscan.io/tx/${HASH}`);
    expect(explorerTxUrl(31337, HASH)).toBeNull();
    expect(explorerTxUrl(11155111, null)).toBeNull();
    expect(explorerTxUrl(11155111, "0x1234")).toBeNull();
  });
});

describe("shouldUseFixture", () => {
  it("falls back only when the endpoint is missing or unreachable", () => {
    expect(shouldUseFixture(404)).toBe(true);
    expect(shouldUseFixture("network-error")).toBe(true);
    expect(shouldUseFixture(500)).toBe(false);
    expect(shouldUseFixture(200)).toBe(false);
  });
});

describe("activityLogEntryKey", () => {
  it("gives distinct keys to same-second SUBMITTED and CONFIRMED entries from the same analysis", () => {
    const base = { at: 1_800_000_000, analysisId: "analysis-1", requestId: HASH as `0x${string}` };
    const submittedKey = activityLogEntryKey({ ...base, status: "SUBMITTED" }, 1);
    const confirmedKey = activityLogEntryKey({ ...base, status: "CONFIRMED" }, 0);
    expect(submittedKey).not.toBe(confirmedKey);
  });
});

describe("formatActivityMessage (B5 readability)", () => {
  it("splits multi-line template explanations into summary, per-agent rows, and drops boilerplate", () => {
    const raw = [
      "No trade. Autonomous mode needs the Market agent's approval, and it did not approve.",
      "Market: NO. 24h change +6.4% is outside [-5%, +5%].",
      "Risk: YES. 5 USDC is within your 10 USDC per-trade limit.",
      "Cost: YES. Slippage 0.20% is within your 0.50% cap.",
      "Simulated data: market data or the quote comes from a local mock, not from a live source.",
      "Demo only. This is not investment advice.",
    ].join("\n");

    const res = formatActivityMessage(raw);
    expect(res.summary).toBe("No trade. Autonomous mode needs the Market agent's approval, and it did not approve.");
    expect(res.agentLines).toEqual([
      { agent: "Market", vote: "NO", reason: "24h change +6.4% is outside [-5%, +5%]." },
      { agent: "Risk", vote: "YES", reason: "5 USDC is within your 10 USDC per-trade limit." },
      { agent: "Cost", vote: "YES", reason: "Slippage 0.20% is within your 0.50% cap." },
    ]);
    expect(res.notes).toEqual([
      "Simulated data: market data or the quote comes from a local mock, not from a live source.",
    ]);
  });

  it("keeps short single-line runner messages intact with no fabricated agent lines", () => {
    const res = formatActivityMessage("Bought 0.000105 WETH for 5 USDC through TradeVault.");
    expect(res.summary).toBe("Bought 0.000105 WETH for 5 USDC through TradeVault.");
    expect(res.agentLines).toEqual([]);
    expect(res.notes).toEqual([]);
  });
});

describe("activityStatusBadges (B5 duplicate badge fix)", () => {
  it("deduplicates identical NO_TRADE decision and status into a single badge", () => {
    expect(activityStatusBadges({ decision: "NO_TRADE", status: "NO_TRADE" })).toEqual([
      { label: "NO_TRADE", tone: "NO_TRADE" },
    ]);
  });

  it("shows distinct Decision and status badges when decision differs from status", () => {
    expect(activityStatusBadges({ decision: "PROPOSED", status: "CONFIRMED" })).toEqual([
      { label: "Decision: PROPOSED", tone: "outline" },
      { label: "CONFIRMED", tone: "CONFIRMED" },
    ]);
  });

  it("shows only status when decision is null", () => {
    expect(activityStatusBadges({ decision: null, status: "ERROR" })).toEqual([{ label: "ERROR", tone: "ERROR" }]);
  });
});

describe("resolveActivityAgentRows (authoritative e.votes)", () => {
  it("keeps all three real votes when an LLM explanation only mentions one agent (partial)", () => {
    const votes = { market: "NO", risk: "YES", cost: "ABSTAIN" } as const;
    const parsed = formatActivityMessage("No trade.\nMarket: NO. 24h change +6.4% is outside [-5%, +5%].");
    expect(resolveActivityAgentRows(votes, parsed.agentLines)).toEqual([
      { agent: "Market", vote: "NO", reason: "24h change +6.4% is outside [-5%, +5%]." },
      { agent: "Risk", vote: "YES", reason: "" },
      { agent: "Cost", vote: "ABSTAIN", reason: "" },
    ]);
  });

  it("keeps authoritative votes and drops contradicting prose when explanation conflicts with e.votes", () => {
    const votes = { market: "NO", risk: "YES", cost: "NO" } as const;
    const parsed = formatActivityMessage(
      [
        "No trade.",
        "Market: YES. 24h change looks calm.",
        "Risk: YES. Within daily cap.",
        "Cost: YES. Slippage is fine.",
      ].join("\n"),
    );
    expect(resolveActivityAgentRows(votes, parsed.agentLines)).toEqual([
      { agent: "Market", vote: "NO", reason: "" },
      { agent: "Risk", vote: "YES", reason: "Within daily cap." },
      { agent: "Cost", vote: "NO", reason: "" },
    ]);
  });

  it("never fabricates vote badges from prose when e.votes is null", () => {
    const parsed = formatActivityMessage("Error.\nMarket: YES. Looks fine.");
    expect(resolveActivityAgentRows(null, parsed.agentLines)).toEqual([]);
  });
});

describe("browser agent rounds reuse activity badges and votes (T52 finding 5)", () => {
  it("renders a single NO_TRADE badge and all three entry.votes pills for a browser agent NO_TRADE round", () => {
    const entry = {
      decision: "NO_TRADE" as const,
      status: "NO_TRADE" as const,
      votes: { market: "NO" as const, risk: "NO" as const, cost: "YES" as const },
    };
    expect(activityStatusBadges(entry)).toEqual([{ label: "NO_TRADE", tone: "NO_TRADE" }]);
    expect(resolveActivityAgentRows(entry.votes, [])).toEqual([
      { agent: "Market", vote: "NO", reason: "" },
      { agent: "Risk", vote: "NO", reason: "" },
      { agent: "Cost", vote: "YES", reason: "" },
    ]);
  });
});

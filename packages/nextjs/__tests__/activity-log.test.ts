import { describe, expect, it } from "vitest";
import {
  activityLogEntryKey,
  explorerTxUrl,
  parseAutonomousLog,
  shouldUseFixture,
} from "~~/components/agenttrust/autonomous/ActivityLog";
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

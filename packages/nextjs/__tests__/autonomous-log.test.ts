import { appendFile, mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GET } from "~~/app/api/autonomous/log/route";
import { appendLogEntry, readLogEntries } from "~~/lib/autonomous/log-store";
import type { AutonomousLogEntry } from "~~/lib/autonomous/types";

const USER_ADDR = "0x1CBA7da7EF26fA520D78f769241A884D9a90666a" as const;
const REQ_ID = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa" as const;
const TX_HASH = "0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" as const;

function makeEntry(overrides: Partial<AutonomousLogEntry> = {}): AutonomousLogEntry {
  return {
    at: 1_765_000_000,
    user: USER_ADDR,
    requestId: REQ_ID,
    analysisId: "analysis-1",
    decision: "PROPOSED",
    reasonCodes: ["OK"],
    votes: { market: "YES", risk: "YES", cost: "YES" },
    amountInUsdc6: "5000000",
    status: "CONFIRMED",
    txHash: TX_HASH,
    message: "Autonomous swap confirmed.",
    ...overrides,
  };
}

const tempDirs: string[] = [];
const originalEnvPath = process.env.AUTONOMOUS_LOG_PATH;

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "agenttrust-log-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  if (originalEnvPath === undefined) {
    delete process.env.AUTONOMOUS_LOG_PATH;
  } else {
    process.env.AUTONOMOUS_LOG_PATH = originalEnvPath;
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      await rm(dir, { recursive: true, force: true });
    }
  }
});

describe("autonomous log store", () => {
  it("returns an empty array when the log file does not exist", async () => {
    const dir = await createTempDir();
    const missing = path.join(dir, "does-not-exist.jsonl");
    expect(await readLogEntries({ filePath: missing })).toEqual([]);
  });

  it("creates missing directories, appends entries, and reads newest first", async () => {
    const dir = await createTempDir();
    const filePath = path.join(dir, "nested", "logs", "autonomous-log.jsonl");

    const first = makeEntry({ at: 1_765_000_010, analysisId: "a-1", status: "NO_TRADE", txHash: null });
    const second = makeEntry({ at: 1_765_000_020, analysisId: "a-2", status: "SUBMITTED" });
    const thirdSameTs = makeEntry({ at: 1_765_000_020, analysisId: "a-3", status: "CONFIRMED" });

    await appendLogEntry(first, filePath);
    await appendLogEntry(second, filePath);
    await appendLogEntry(thirdSameTs, filePath);

    const entries = await readLogEntries({ filePath });
    expect(entries.map(e => e.analysisId)).toEqual(["a-3", "a-2", "a-1"]);
  });

  it("enforces default (50), explicit, and maximum (200) read limits", async () => {
    const dir = await createTempDir();
    const filePath = path.join(dir, "limit.jsonl");

    for (let i = 1; i <= 210; i++) {
      await appendLogEntry(makeEntry({ at: 1_765_000_000 + i, analysisId: `a-${i}` }), filePath);
    }

    const defaultEntries = await readLogEntries({ filePath });
    expect(defaultEntries).toHaveLength(50);
    expect(defaultEntries[0].analysisId).toBe("a-210");

    const smallEntries = await readLogEntries({ filePath, limit: 3 });
    expect(smallEntries.map(e => e.analysisId)).toEqual(["a-210", "a-209", "a-208"]);

    const cappedEntries = await readLogEntries({ filePath, limit: 500 });
    expect(cappedEntries).toHaveLength(200);
    expect(cappedEntries[0].analysisId).toBe("a-210");
    expect(cappedEntries[199].analysisId).toBe("a-11");
  });

  it("skips corrupt JSON and schema-invalid lines without failing", async () => {
    const dir = await createTempDir();
    const filePath = path.join(dir, "corrupt.jsonl");

    const valid1 = makeEntry({ at: 1_765_000_001, analysisId: "valid-1" });
    const valid2 = makeEntry({ at: 1_765_000_002, analysisId: "valid-2" });

    await appendLogEntry(valid1, filePath);
    await appendFile(
      filePath,
      [
        "not valid json {",
        JSON.stringify({ at: 1_765_000_003, user: "not-an-address", status: "CONFIRMED" }),
        JSON.stringify({ ...valid1, amountInUsdc6: "12.34" }),
        "",
      ].join("\n") + "\n",
      "utf8",
    );
    await appendLogEntry(valid2, filePath);

    const entries = await readLogEntries({ filePath });
    expect(entries.map(e => e.analysisId)).toEqual(["valid-2", "valid-1"]);
  });

  it("throws on invalid entries in appendLogEntry", async () => {
    const dir = await createTempDir();
    const filePath = path.join(dir, "invalid.jsonl");

    await expect(appendLogEntry(makeEntry({ user: "0x1234" as `0x${string}` }), filePath)).rejects.toThrow();
    await expect(appendLogEntry(makeEntry({ requestId: "0xdead" as `0x${string}` }), filePath)).rejects.toThrow();
    await expect(appendLogEntry(makeEntry({ txHash: "0xbeef" as `0x${string}` }), filePath)).rejects.toThrow();
    await expect(appendLogEntry(makeEntry({ amountInUsdc6: "5.5" }), filePath)).rejects.toThrow();
    await expect(appendLogEntry(makeEntry({ at: -1 }), filePath)).rejects.toThrow();

    expect(await readLogEntries({ filePath })).toEqual([]);
  });
});

describe("GET /api/autonomous/log", () => {
  it("returns 200 with no-store header, honors valid limit, and falls back to 50 on invalid limit", async () => {
    const dir = await createTempDir();
    const filePath = path.join(dir, "api.jsonl");
    process.env.AUTONOMOUS_LOG_PATH = filePath;

    for (let i = 1; i <= 55; i++) {
      await appendLogEntry(makeEntry({ at: 1_765_000_000 + i, analysisId: `api-${i}` }), filePath);
    }

    const resLimited = await GET(new Request("http://localhost:3000/api/autonomous/log?limit=2"));
    expect(resLimited.status).toBe(200);
    expect(resLimited.headers.get("cache-control")).toBe("no-store");
    const bodyLimited = (await resLimited.json()) as { entries: AutonomousLogEntry[] };
    expect(bodyLimited.entries.map(e => e.analysisId)).toEqual(["api-55", "api-54"]);

    for (const invalidQuery of ["?limit=0", "?limit=201", "?limit=abc", "?limit=-5"]) {
      const resFallback = await GET(new Request(`http://localhost:3000/api/autonomous/log${invalidQuery}`));
      expect(resFallback.status).toBe(200);
      const bodyFallback = (await resFallback.json()) as { entries: AutonomousLogEntry[] };
      expect(bodyFallback.entries).toHaveLength(50);
    }
  });

  it("returns 500 INTERNAL_ERROR without leaking paths or stack traces on read error", async () => {
    const dir = await createTempDir();
    // Pointing AUTONOMOUS_LOG_PATH to a directory forces EISDIR on readFile.
    process.env.AUTONOMOUS_LOG_PATH = dir;

    const res = await GET(new Request("http://localhost:3000/api/autonomous/log"));
    expect(res.status).toBe(500);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: "INTERNAL_ERROR" });
    expect(text).not.toContain(dir);
    expect(text).not.toContain("EISDIR");
  });
});

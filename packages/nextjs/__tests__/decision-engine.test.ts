import { describe, expect, it } from "vitest";
import { decide } from "~~/lib/decision/engine";
import type { AgentName, AgentResult, Mode, ReasonCode, Vote } from "~~/lib/types";

const NOW = 1_800_000_000;
const VOTES: Vote[] = ["YES", "NO", "ABSTAIN"];

function agent(name: AgentName, vote: Vote): AgentResult {
  return { agent: name, vote, metrics: {}, reasonCode: "OK", reasonFacts: [], observedAtUnixSeconds: NOW };
}

function agents(market: Vote, risk: Vote, cost: Vote): AgentResult[] {
  return [agent("market", market), agent("risk", risk), agent("cost", cost)];
}

function run(market: Vote, risk: Vote, cost: Vote, mode: Mode = "manual", dataIssues: ReasonCode[] = []) {
  return decide(agents(market, risk, cost), { mode, dataIssues });
}

describe("decide: acceptance table (ARCHITECTURE 7.5)", () => {
  it.each([
    ["YES", "YES", "YES", "manual", [], "PROPOSED", [], false],
    ["NO", "YES", "YES", "manual", [], "PROPOSED", [], true],
    ["ABSTAIN", "YES", "YES", "manual", [], "PROPOSED", [], true],
    ["YES", "ABSTAIN", "YES", "manual", [], "NO_TRADE", ["RISK_VETO"], false],
    ["YES", "YES", "NO", "manual", [], "NO_TRADE", ["COST_VETO"], false],
    ["YES", "NO", "NO", "manual", [], "NO_TRADE", ["RISK_VETO", "COST_VETO"], false],
    ["NO", "YES", "YES", "autonomous", [], "NO_TRADE", ["MARKET_REQUIRED"], false],
    ["YES", "YES", "YES", "autonomous", [], "PROPOSED", [], false],
    ["YES", "YES", "YES", "manual", ["STALE_QUOTE"], "NO_TRADE", ["STALE_QUOTE"], false],
    ["YES", "YES", "YES", "manual", ["MARKET_DATA_UNAVAILABLE"], "NO_TRADE", ["MARKET_DATA_UNAVAILABLE"], false],
  ] as const)(
    "market=%s risk=%s cost=%s mode=%s issues=%j -> %s %j warning=%s",
    (market, risk, cost, mode, issues, decision, reasonCodes, marketWarning) => {
      expect(run(market, risk, cost, mode, [...issues])).toMatchObject({
        decision,
        reasonCodes: [...reasonCodes],
        marketWarning,
      });
    },
  );

  it("2 of 3 YES is not enough when Risk or Cost says NO", () => {
    expect(run("YES", "NO", "YES").decision).toBe("NO_TRADE");
    expect(run("YES", "YES", "NO").decision).toBe("NO_TRADE");
  });

  it("keeps every reason together: data issue plus both vetoes plus market requirement", () => {
    expect(run("NO", "NO", "ABSTAIN", "autonomous", ["STALE_MARKET_DATA"]).reasonCodes).toEqual([
      "STALE_MARKET_DATA",
      "RISK_VETO",
      "COST_VETO",
      "MARKET_REQUIRED",
    ]);
  });

  it("counts votes", () => {
    expect(run("NO", "YES", "ABSTAIN")).toMatchObject({ yesCount: 1, noCount: 1, abstainCount: 1 });
    expect(run("YES", "YES", "YES")).toMatchObject({ yesCount: 3, noCount: 0, abstainCount: 0 });
  });
});

describe("decide: agent set validation", () => {
  const opts = { mode: "manual" as const, dataIssues: [] };

  it("missing agent -> NO_TRADE MISSING_AGENT", () => {
    const result = decide([agent("market", "YES"), agent("risk", "YES")], opts);
    expect(result).toMatchObject({ decision: "NO_TRADE", reasonCodes: ["MISSING_AGENT"] });
  });

  it("no agents -> NO_TRADE MISSING_AGENT", () => {
    expect(decide([], opts)).toMatchObject({ decision: "NO_TRADE", reasonCodes: ["MISSING_AGENT"] });
  });

  it("duplicate agent -> NO_TRADE DUPLICATE_AGENT, even with all YES votes", () => {
    const result = decide([...agents("YES", "YES", "YES"), agent("cost", "YES")], opts);
    expect(result).toMatchObject({ decision: "NO_TRADE", reasonCodes: ["DUPLICATE_AGENT"] });
  });

  it("duplicate replacing a missing one -> both codes", () => {
    const result = decide([agent("market", "YES"), agent("risk", "YES"), agent("risk", "YES")], opts);
    expect(result).toMatchObject({ decision: "NO_TRADE", reasonCodes: ["MISSING_AGENT", "DUPLICATE_AGENT"] });
  });

  it("unknown agent name -> NO_TRADE", () => {
    const unknown = { ...agent("market", "YES"), agent: "oracle" } as unknown as AgentResult;
    const result = decide([...agents("YES", "YES", "YES"), unknown], opts);
    expect(result).toMatchObject({ decision: "NO_TRADE", reasonCodes: ["MISSING_AGENT"] });
  });

  it("agent order does not matter", () => {
    const reversed = [...agents("NO", "YES", "YES")].reverse();
    expect(decide(reversed, opts)).toMatchObject({ decision: "PROPOSED", marketWarning: true });
  });

  it("unexpected vote value is treated as a veto, never as YES", () => {
    const weird = { ...agent("risk", "YES"), vote: "MAYBE" } as unknown as AgentResult;
    const result = decide([agent("market", "YES"), weird, agent("cost", "YES")], opts);
    expect(result).toMatchObject({ decision: "NO_TRADE", reasonCodes: ["RISK_VETO"] });
  });

  it("deduplicates repeated data issues", () => {
    const result = decide(agents("YES", "YES", "YES"), {
      mode: "manual",
      dataIssues: ["STALE_QUOTE", "STALE_QUOTE"],
    });
    expect(result).toMatchObject({ decision: "NO_TRADE", reasonCodes: ["STALE_QUOTE"] });
  });

  it("treats a malformed data issue list as INVALID_DATA (when in doubt, NO_TRADE)", () => {
    const allYes = agents("YES", "YES", "YES");
    expect(decide(allYes, { mode: "manual", dataIssues: ["OK"] })).toMatchObject({
      decision: "NO_TRADE",
      reasonCodes: ["INVALID_DATA"],
    });
    expect(decide(allYes, { mode: "manual", dataIssues: ["RISK_VETO"] })).toMatchObject({
      decision: "NO_TRADE",
      reasonCodes: ["INVALID_DATA"],
    });
    expect(decide(allYes, { mode: "manual", dataIssues: ["OK", "STALE_QUOTE"] }).reasonCodes).toEqual([
      "INVALID_DATA",
      "STALE_QUOTE",
    ]);
    const notArray = { mode: "manual", dataIssues: undefined } as unknown as Parameters<typeof decide>[1];
    expect(decide(allYes, notArray)).toMatchObject({ decision: "NO_TRADE", reasonCodes: ["INVALID_DATA"] });
  });

  it("does not mutate its input", () => {
    const input = agents("YES", "YES", "YES");
    const issues: ReasonCode[] = ["STALE_QUOTE"];
    const snapshot = JSON.stringify({ input, issues });
    decide(input, { mode: "manual", dataIssues: issues });
    expect(JSON.stringify({ input, issues })).toBe(snapshot);
  });
});

describe("decide: all 27 vote combinations", () => {
  const combos = VOTES.flatMap(m => VOTES.flatMap(r => VOTES.map(c => [m, r, c] as const)));

  it("has 27 combinations", () => expect(combos).toHaveLength(27));

  it.each(["manual", "autonomous"] as const)("%s mode follows the rules for every combination", mode => {
    let proposed = 0;
    for (const [m, r, c] of combos) {
      const result = run(m, r, c, mode);
      const shouldPropose = r === "YES" && c === "YES" && (mode === "manual" || m === "YES");
      expect(result.decision, `${m}/${r}/${c}`).toBe(shouldPropose ? "PROPOSED" : "NO_TRADE");
      expect(result.marketWarning, `${m}/${r}/${c}`).toBe(shouldPropose && m !== "YES");
      if (!shouldPropose) expect(result.reasonCodes.length, `${m}/${r}/${c}`).toBeGreaterThan(0);
      else expect(result.reasonCodes, `${m}/${r}/${c}`).toEqual([]);
      if (result.decision === "PROPOSED") proposed++;
    }
    expect(proposed).toBe(mode === "manual" ? 3 : 1);
    expect(combos.length - proposed).toBe(mode === "manual" ? 24 : 26);
  });

  it("any data issue turns every combination into NO_TRADE", () => {
    for (const [m, r, c] of combos) {
      for (const mode of ["manual", "autonomous"] as const) {
        const result = run(m, r, c, mode, ["INVALID_DATA"]);
        expect(result.decision).toBe("NO_TRADE");
        expect(result.reasonCodes[0]).toBe("INVALID_DATA");
      }
    }
  });
});

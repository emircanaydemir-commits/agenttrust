import { describe, expect, it } from "vitest";
import {
  APP_HREF,
  LIMITATIONS_HREF,
  POLICY_HREF,
  agents,
  decisionRules,
  facts,
  guardrails,
  hero,
  modes,
  story,
} from "~~/components/agenttrust/landing/content";
import {
  MARKET_MAX_ABS_CHANGE_24H_BPS,
  MAX_AMOUNT_IN_USDC6,
  MAX_TWAP_PREMIUM_BPS,
  RISK_RANGE_LIMIT_BPS,
  TWAP_WINDOW_S,
} from "~~/lib/constants";
import { formatBps } from "~~/lib/format";

const rule = (name: string) => agents.find(a => a.agent === name)?.rule ?? "";

describe("landing copy stays in sync with the agent rules", () => {
  it("describes the three agents, in voting order", () => {
    expect(agents.map(a => a.agent)).toEqual(["market", "risk", "cost"]);
  });

  it("quotes the Market threshold from the constants", () => {
    expect(rule("market")).toContain(`±${formatBps(MARKET_MAX_ABS_CHANGE_24H_BPS)}`);
  });

  it("quotes every Risk profile limit from the constants", () => {
    for (const profile of ["low", "medium", "high"] as const) {
      expect(rule("risk")).toContain(`${formatBps(RISK_RANGE_LIMIT_BPS[profile])} ${profile}`);
    }
  });

  it("quotes the Cost premium and the pool average window from the constants", () => {
    expect(rule("cost")).toContain(formatBps(MAX_TWAP_PREMIUM_BPS));
    expect(rule("cost")).toContain(`${TWAP_WINDOW_S / 60}-minute average`);
  });

  it("quotes the per-trade cap from the constants", () => {
    const cap = (MAX_AMOUNT_IN_USDC6 / 10n ** 6n).toLocaleString("en-US");
    expect(facts.join(" ")).toContain(`${cap} USDC`);
  });
});

describe("landing copy makes no claims it cannot back", () => {
  it("says the decision is a rule, not a majority vote", () => {
    expect(decisionRules[0]).toMatch(/Risk and Cost both say yes/);
    expect(decisionRules.join(" ")).toMatch(/not a majority vote/);
    expect(decisionRules.join(" ")).toMatch(/always ends in no trade/);
  });

  it("lists the guardrail scenarios: five blocked, one allowed", () => {
    expect(guardrails.filter(g => g.outcome === "blocked")).toHaveLength(5);
    expect(guardrails.filter(g => g.outcome === "allowed")).toHaveLength(1);
  });

  it("shows no prices, amounts or results in the story", () => {
    expect(story.map(s => s.id)).toEqual([1, 2, 3, 4, 5]);
    for (const step of story) expect(`${step.title} ${step.body}`).not.toMatch(/\d/);
  });

  it("names the testnet and never promises profit or safety", () => {
    expect(hero.eyebrow).toMatch(/Sepolia testnet/);
    const all = [hero.title, hero.body, ...story.map(s => s.body), ...agents.map(a => a.rule), ...decisionRules]
      .join(" ")
      .toLowerCase();
    for (const word of ["guarantee", "profit", "risk-free", "safe ", "audited", "mainnet"]) {
      expect(all).not.toContain(word);
    }
  });
});

describe("landing links", () => {
  it("sends people to the two real flows", () => {
    expect(APP_HREF).toBe("/manual");
    expect(POLICY_HREF).toBe("/autonomous");
    expect(modes.map(m => m.href)).toEqual([APP_HREF, POLICY_HREF]);
  });

  it("links the known limitations in the README", () => {
    expect(LIMITATIONS_HREF).toMatch(/^https:\/\/github\.com\/.+#known-limitations$/);
  });
});

import { describe, expect, it } from "vitest";
import { readableReasons, reasonLabel } from "~~/lib/explain/reason-label";
import { REASON_TEXT } from "~~/lib/explain/templates";

describe("reasonLabel", () => {
  it("uses REASON_TEXT for every decision code", () => {
    for (const [code, text] of Object.entries(REASON_TEXT)) expect(reasonLabel(code)).toBe(text);
    expect(reasonLabel("COST_VETO")).toBe("The Cost agent did not approve.");
    expect(reasonLabel("STALE_QUOTE")).toBe("The Uniswap quote has expired.");
  });

  it.each([
    ["POLICY_NOT_SET", "No active agent policy for this wallet."],
    ["AGENT_MISMATCH", "The policy names a different agent wallet."],
    ["POLICY_EXPIRED", "The agent policy has expired."],
    ["DAILY_LIMIT_REACHED", "The daily limit is reached."],
    ["MAX_TRADES_PER_RUN", "The runner stopped after its maximum number of trades for one run (demo safety limit)."],
  ])("labels the runner code %s", (code, text) => {
    expect(reasonLabel(code)).toBe(text);
  });

  it("shows an unknown code as it is", () => {
    expect(reasonLabel("SOMETHING_NEW")).toBe("SOMETHING_NEW");
    expect(reasonLabel("toString")).toBe("toString"); // no prototype lookups
  });
});

describe("readableReasons", () => {
  it("leaves out OK and repeats each reason once", () => {
    expect(readableReasons(["OK"])).toEqual([]);
    expect(readableReasons(["RISK_VETO", "OK", "RISK_VETO", "MARKET_REQUIRED"])).toEqual([
      "The Risk agent did not approve.",
      "Autonomous mode needs the Market agent's approval, and it did not approve.",
    ]);
  });
});

import { describe, expect, it } from "vitest";
import { historyEmptyState } from "~~/components/agenttrust/history/empty-state";

describe("historyEmptyState", () => {
  it("asks for a wallet and offers the connect button when no wallet is connected", () => {
    const copy = historyEmptyState("no-wallet");
    expect(copy.title).toBe("Connect your wallet");
    expect(copy.action).toBe("connect");
    expect(copy.body).toMatch(/Sepolia/);
  });

  it("says there are no trades yet and points to the two ways of trading", () => {
    const copy = historyEmptyState("no-trades");
    expect(copy.title).toBe("No trades yet");
    expect(copy.action).toBe("trade");
    expect(copy.body).toMatch(/Manual or Autonomous/);
  });

  it("never mentions sample or simulated rows", () => {
    for (const kind of ["no-wallet", "no-trades"] as const) {
      const { title, body } = historyEmptyState(kind);
      expect(`${title} ${body}`).not.toMatch(/sample|example|simulated|demo/i);
    }
  });
});

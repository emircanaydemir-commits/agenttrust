import { describe, expect, it, vi } from "vitest";
import {
  type OnchainPolicyState,
  type RunnerConfig,
  type RunnerDeps,
  initialRunnerState,
  runRound,
} from "~~/lib/autonomous/runner-core";
import type { AutonomousLogEntry } from "~~/lib/autonomous/types";
import { mockAnalysis } from "~~/lib/mock/analysis-fixtures";
import type { AnalyzeRequest } from "~~/lib/types";

/**
 * Security finding O2: if `send` throws after the node already accepted the transaction (lost response,
 * timeout), the runner must not treat the trade as "not sent". Otherwise the next round, 60 s later,
 * skips the cooldown and can send a second trade, and MAX_TRADES_PER_RUN does not count the first one.
 */
const NOW = 1_800_000_000;
const TODAY = BigInt(Math.floor(NOW / 86_400));
const USER = "0x1CBA7da7EF26fA520D78f769241A884D9a90666a" as const;
const AGENT = "0x58aAb78686218ab0Df43DC5D9F6eF9428d2822D5" as const;

const config: RunnerConfig = {
  user: USER,
  agent: AGENT,
  chainId: 11155111,
  riskProfile: "high",
  amountInUsdc6: 5_000_000n,
  cooldownS: 600,
  maxTradesPerRun: 3,
};

const policy: OnchainPolicyState = {
  agent: AGENT,
  maxAmountPerTrade: 10_000_000n,
  dailyLimit: 25_000_000n,
  maxUsdcPerEthX6: 60_000_000_000n,
  maxSlippageBps: 100,
  validUntil: NOW + 3_600,
  spentToday: 0n,
  spentDay: TODAY,
};

function depsWithFailingSend(error: Error) {
  const log: AutonomousLogEntry[] = [];
  let now = NOW;
  const d: RunnerDeps = {
    now: () => now,
    readPolicy: vi.fn(async () => policy),
    analyze: vi.fn(async (req: AnalyzeRequest) => ({
      ...mockAnalysis("proposed", req.conditions, now),
      mode: "autonomous" as const,
    })),
    simulate: vi.fn(async () => ({ ok: true as const })),
    send: vi.fn(async () => {
      throw error;
    }),
    waitForReceipt: vi.fn(async () => "success" as const),
    appendLog: vi.fn(async (e: AutonomousLogEntry) => {
      log.push(e);
    }),
  };
  return { d, log, advance: (s: number) => (now += s) };
}

describe("runner: send fails after the transaction may have been broadcast", () => {
  it("applies the cooldown and counts the trade, so the next round does not send again", async () => {
    const { d, advance } = depsWithFailingSend(new Error("The request took too long to respond."));

    const first = await runRound(config, d, initialRunnerState);
    expect(first.outcome).toBe("ERROR");
    expect(first.state).toMatchObject({ lastTradeAt: NOW, tradesThisRun: 1 });

    advance(60); // next polling round
    const second = await runRound(config, d, first.state);
    expect(second.outcome).toBe("SKIPPED");
    expect(d.send).toHaveBeenCalledTimes(1);
  });

  it("logs that the trade may have been sent, without the raw error", async () => {
    const secret = "https://rpc.example/v2/SECRET";
    const { d, log } = depsWithFailingSend(new TypeError(`fetch failed ${secret}`));

    await runRound(config, d, initialRunnerState);

    expect(log.at(-1)).toMatchObject({ status: "ERROR", txHash: null });
    expect(log.at(-1)?.message).toMatch(/may have been sent/i);
    expect(JSON.stringify(log)).not.toContain("SECRET");
  });

  it("still does not count a trade when the failure happens before sending (analysis)", async () => {
    const { d } = depsWithFailingSend(new Error("unused"));
    d.analyze = vi.fn(async () => {
      throw new Error("Analysis unavailable");
    });

    const res = await runRound(config, d, initialRunnerState);
    expect(res.outcome).toBe("ERROR");
    expect(res.state).toMatchObject({ lastTradeAt: null, tradesThisRun: 0 });
  });
});

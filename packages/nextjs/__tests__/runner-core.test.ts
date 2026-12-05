import { describe, expect, it, vi } from "vitest";
import {
  type OnchainPolicyState,
  type RunnerConfig,
  type RunnerDeps,
  type RunnerState,
  initialRunnerState,
  policySkipReason,
  remainingToday,
  runRound,
  tradeAmount,
  withinPolicy,
} from "~~/lib/autonomous/runner-core";
import type { AutonomousLogEntry } from "~~/lib/autonomous/types";
import { mockAnalysis } from "~~/lib/mock/analysis-fixtures";
import type { AnalyzeRequest } from "~~/lib/types";

const NOW = 1_800_000_000;
const TODAY = BigInt(Math.floor(NOW / 86_400));
const USER = "0x1CBA7da7EF26fA520D78f769241A884D9a90666a" as const;
const AGENT = "0x58aAb78686218ab0Df43DC5D9F6eF9428d2822D5" as const;
const TX = `0x${"ab".repeat(32)}` as const;

const config: RunnerConfig = {
  user: USER,
  agent: AGENT,
  chainId: 11155111,
  riskProfile: "high",
  amountInUsdc6: 5_000_000n,
  cooldownS: 600,
  maxTradesPerRun: 3,
};

const policy = (over: Partial<OnchainPolicyState> = {}): OnchainPolicyState => ({
  agent: AGENT,
  maxAmountPerTrade: 10_000_000n,
  dailyLimit: 25_000_000n,
  maxUsdcPerEthX6: 60_000_000_000n,
  maxSlippageBps: 100,
  validUntil: NOW + 3_600,
  spentToday: 0n,
  spentDay: TODAY,
  ...over,
});

type Scenario = Parameters<typeof mockAnalysis>[0];

function deps(over: Partial<RunnerDeps> & { scenario?: Scenario; policyState?: OnchainPolicyState } = {}) {
  const log: AutonomousLogEntry[] = [];
  const analyze = vi.fn(async (req: AnalyzeRequest) => ({
    ...mockAnalysis(over.scenario ?? "proposed", req.conditions, NOW),
    mode: "autonomous" as const,
  }));
  const d: RunnerDeps = {
    now: () => NOW,
    readPolicy: vi.fn(async () => over.policyState ?? policy()),
    analyze,
    simulate: vi.fn(async () => ({ ok: true as const })),
    send: vi.fn(async () => TX),
    waitForReceipt: vi.fn(async () => "success" as const),
    appendLog: vi.fn(async (e: AutonomousLogEntry) => {
      log.push(e);
    }),
    ...over,
  };
  return { d, log, analyze };
}

describe("policy helpers", () => {
  it("skip reasons: not set, other agent (case-insensitive match passes), expired, daily limit", () => {
    expect(policySkipReason(policy({ agent: "0x0000000000000000000000000000000000000000" }), config, NOW)).toBe(
      "POLICY_NOT_SET",
    );
    expect(policySkipReason(policy({ agent: USER }), config, NOW)).toBe("AGENT_MISMATCH");
    expect(policySkipReason(policy({ agent: AGENT.toLowerCase() as `0x${string}` }), config, NOW)).toBeNull();
    expect(policySkipReason(policy({ validUntil: NOW }), config, NOW)).toBeNull(); // same rule as the contract
    expect(policySkipReason(policy({ validUntil: NOW - 1 }), config, NOW)).toBe("POLICY_EXPIRED");
    expect(policySkipReason(policy({ spentToday: 25_000_000n }), config, NOW)).toBe("DAILY_LIMIT_REACHED");
  });

  it("spend from another UTC day does not count (contract day rule)", () => {
    expect(remainingToday(policy({ spentToday: 25_000_000n, spentDay: TODAY - 1n }), NOW)).toBe(25_000_000n);
    expect(remainingToday(policy({ spentToday: 20_000_000n }), NOW)).toBe(5_000_000n);
  });

  it("trade amount is the smallest of runner limit, per-trade limit and what is left today", () => {
    expect(tradeAmount(config, policy(), NOW)).toBe(5_000_000n);
    expect(tradeAmount(config, policy({ maxAmountPerTrade: 3_000_000n }), NOW)).toBe(3_000_000n);
    expect(tradeAmount(config, policy({ spentToday: 23_000_000n }), NOW)).toBe(2_000_000n);
  });

  it("withinPolicy rejects params looser than the policy", () => {
    const p = mockAnalysis("proposed", { ...config, ...conditionsFor(policy()) }, NOW).buyParams!;
    expect(withinPolicy(p, policy(), NOW)).toBe(true);
    expect(withinPolicy({ ...p, maxSlippageBps: 101 }, policy(), NOW)).toBe(false);
    expect(withinPolicy({ ...p, maxUsdcPerEthX6: "60000000001" }, policy(), NOW)).toBe(false);
    expect(withinPolicy({ ...p, amountIn: "10000001" }, policy(), NOW)).toBe(false);
  });
});

function conditionsFor(p: OnchainPolicyState) {
  return {
    amountInUsdc6: "5000000",
    maxUsdcPerEthX6: p.maxUsdcPerEthX6.toString(),
    riskProfile: "high" as const,
    maxSlippageBps: p.maxSlippageBps,
  };
}

describe("runRound", () => {
  it("PROPOSED: analyzes in autonomous mode with policy limits, simulates, sends, logs SUBMITTED then CONFIRMED", async () => {
    const { d, log, analyze } = deps();
    const res = await runRound(config, d, initialRunnerState);

    expect(analyze).toHaveBeenCalledWith({
      conditions: {
        amountInUsdc6: "5000000",
        maxUsdcPerEthX6: "60000000000",
        riskProfile: "high",
        maxSlippageBps: 100,
      },
      userAddress: USER,
      chainId: 11155111,
      mode: "autonomous",
    });
    expect(d.simulate).toHaveBeenCalledBefore(d.send as never);
    expect(log.map(e => e.status)).toEqual(["SUBMITTED", "CONFIRMED"]);
    expect(log[1]).toMatchObject({
      txHash: TX,
      decision: "PROPOSED",
      votes: { market: "YES", risk: "YES", cost: "YES" },
    });
    expect(res).toMatchObject({ outcome: "CONFIRMED", stop: false, state: { lastTradeAt: NOW, tradesThisRun: 1 } });
  });

  it("NO_TRADE: logs the veto and sends nothing", async () => {
    const { d, log } = deps({ scenario: "cost-veto" });
    const res = await runRound(config, d, initialRunnerState);

    expect(res.outcome).toBe("NO_TRADE");
    expect(d.simulate).not.toHaveBeenCalled();
    expect(d.send).not.toHaveBeenCalled();
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ status: "NO_TRADE", decision: "NO_TRADE", txHash: null });
    expect(log[0].reasonCodes).toContain("COST_VETO");
  });

  it("simulation failure: logs the error name, sends nothing", async () => {
    const { d, log } = deps({
      simulate: vi.fn(async () => ({ ok: false as const, errorName: "PolicyLimitExceeded" })),
    });
    const res = await runRound(config, d, initialRunnerState);

    expect(res.outcome).toBe("SIMULATION_FAILED");
    expect(d.send).not.toHaveBeenCalled();
    expect(log[0].status).toBe("SIMULATION_FAILED");
    expect(log[0].message).toContain("PolicyLimitExceeded");
  });

  it("reverted receipt is logged as REVERTED and still counts for cooldown", async () => {
    const { d, log } = deps({ waitForReceipt: vi.fn(async () => "reverted" as const) });
    const res = await runRound(config, d, initialRunnerState);

    expect(log.map(e => e.status)).toEqual(["SUBMITTED", "REVERTED"]);
    expect(res.state).toMatchObject({ lastTradeAt: NOW, tradesThisRun: 1 });
  });

  it("inactive policy: no analysis; the same skip reason is logged only once", async () => {
    const { d, log, analyze } = deps({ policyState: policy({ validUntil: NOW - 1 }) });
    const first = await runRound(config, d, initialRunnerState);
    const second = await runRound(config, d, first.state);

    expect(analyze).not.toHaveBeenCalled();
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ status: "NO_TRADE", reasonCodes: ["POLICY_EXPIRED"] });
    expect(second.outcome).toBe("SKIPPED");
  });

  it("cooldown: no chain read and no analysis until COOLDOWN_S has passed", async () => {
    const { d } = deps();
    const state: RunnerState = { ...initialRunnerState, lastTradeAt: NOW - 599, tradesThisRun: 1 };
    expect((await runRound(config, d, state)).outcome).toBe("SKIPPED");
    expect(d.readPolicy).not.toHaveBeenCalled();

    const later = await runRound(config, d, { ...state, lastTradeAt: NOW - 600 });
    expect(later.outcome).toBe("CONFIRMED");
  });

  it("stops after MAX_TRADES_PER_RUN", async () => {
    const { d, log } = deps();
    const res = await runRound(config, d, { ...initialRunnerState, tradesThisRun: 3 });

    expect(res).toMatchObject({ outcome: "MAX_TRADES_REACHED", stop: true });
    expect(d.readPolicy).not.toHaveBeenCalled();
    expect(log[0].reasonCodes).toEqual(["MAX_TRADES_PER_RUN"]);
  });

  it("errors never throw: logged as ERROR with the error name only; a sent tx keeps its cooldown", async () => {
    const secret = "https://rpc.example/v2/SECRET";
    const { d, log } = deps({
      waitForReceipt: vi.fn(async () => {
        throw new TypeError(`fetch failed ${secret}`);
      }),
    });
    const res = await runRound(config, d, initialRunnerState);

    expect(res.outcome).toBe("ERROR");
    expect(res.state).toMatchObject({ lastTradeAt: NOW, tradesThisRun: 1 });
    expect(log.at(-1)).toMatchObject({ status: "ERROR", txHash: TX });
    expect(JSON.stringify(log)).not.toContain("SECRET");
  });

  it("publishes ENS status after CONFIRMED and never fails the trade if ENS write fails", async () => {
    const warnings: string[] = [];
    const publishStatus = vi.fn(async () => ({
      status: "failed" as const,
      errorName: "ContractFunctionExecutionError",
    }));
    const { d } = deps({
      policyState: policy({ spentToday: 10_000_000n }),
      publishStatus,
      onWarning: msg => warnings.push(msg),
    });

    const res = await runRound(config, d, initialRunnerState);
    expect(res.outcome).toBe("CONFIRMED");
    expect(res.state).toMatchObject({ lastTradeAt: NOW, tradesThisRun: 1 });
    expect(publishStatus).toHaveBeenCalledWith({
      lastTx: TX,
      at: NOW,
      spentTodayUsdc6: "15000000",
      trades: 1,
    });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("ContractFunctionExecutionError");
  });
});

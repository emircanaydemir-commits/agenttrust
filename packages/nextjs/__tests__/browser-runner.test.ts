import { type Hex, type PublicClient } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { afterEach, describe, expect, it, vi } from "vitest";
import { browserAgentStatus, browserRunnerConfig, createBrowserRunner } from "~~/lib/autonomous/browser-runner";
import { initialRunnerState, runRound } from "~~/lib/autonomous/runner-core";
import { defaultConditions, mockAnalysis } from "~~/lib/mock/analysis-fixtures";
import type { AnalysisResult } from "~~/lib/types";

const USER = `0x${"11".repeat(20)}` as const;
const OTHER = `0x${"22".repeat(20)}` as const;
const HASH = `0x${"33".repeat(32)}` as const;
const NOW = 1_800_000_000;
const scope = { user: USER, chainId: sepolia.id };

function harness(options: { noTrade?: boolean; failSimulation?: boolean; mismatch?: boolean } = {}) {
  const key = generatePrivateKey();
  const agent = privateKeyToAccount(key).address as Hex;
  const fixture = mockAnalysis(options.noTrade ? "cost-veto" : "proposed", defaultConditions, NOW);
  const analysis: AnalysisResult = {
    ...fixture,
    mode: "autonomous",
    quote: fixture.quote && { ...fixture.quote, chainId: sepolia.id },
    explanation: { ...fixture.explanation, text: key },
  };
  const request = vi.fn().mockResolvedValue(HASH);
  const simulateContract = options.failSimulation
    ? vi.fn().mockRejectedValue(new Error(key))
    : vi.fn().mockResolvedValue({});
  const publicClient = {
    request,
    simulateContract,
    readContract: vi.fn(({ functionName }) =>
      Promise.resolve(
        functionName === "policies"
          ? [options.mismatch ? OTHER : agent, 100_000_000n, 200_000_000n, 4_000_000_000n, 100, BigInt(NOW + 100)]
          : 0n,
      ),
    ),
    estimateGas: vi.fn().mockResolvedValue(100_000n),
    getGasPrice: vi.fn().mockResolvedValue(1_000_000_000n),
    getTransactionCount: vi.fn().mockResolvedValue(0),
    waitForTransactionReceipt: vi.fn().mockResolvedValue({ status: "success" }),
  };
  const fetchAnalysis = vi.fn<typeof fetch>().mockResolvedValue(Response.json(analysis));
  const appendLog = vi.fn().mockResolvedValue(undefined);
  const deps = createBrowserRunner({
    chain: sepolia,
    publicClient: publicClient as unknown as PublicClient,
    privateKey: key,
    vault: OTHER,
    scope,
    active: () => true,
    fetchAnalysis,
    appendLog,
  });
  return {
    key,
    request,
    fetchAnalysis,
    appendLog,
    run: () =>
      runRound(
        browserRunnerConfig(scope, agent, 100_000_000n, "medium"),
        { ...deps, now: () => NOW },
        initialRunnerState,
      ),
  };
}

afterEach(() => vi.restoreAllMocks());

describe("browser runner", () => {
  it("records NO_TRADE without broadcasting or exposing the key", async () => {
    const { key, request, fetchAnalysis, appendLog, run } = harness({ noTrade: true });
    const consoleCalls = ["log", "warn", "error", "info", "debug"].map(method =>
      vi.spyOn(console, method as "log").mockImplementation(() => {}),
    );
    expect((await run()).outcome).toBe("NO_TRADE");
    expect(request).not.toHaveBeenCalled();
    const body = JSON.parse(String(fetchAnalysis.mock.calls[0][1]?.body));
    expect(Object.keys(body).sort()).toEqual(["chainId", "conditions", "mode", "userAddress"]);
    expect(Object.keys(body.conditions).sort()).toEqual([
      "amountInUsdc6",
      "maxSlippageBps",
      "maxUsdcPerEthX6",
      "riskProfile",
    ]);
    expect(JSON.stringify([body, appendLog.mock.calls, consoleCalls.map(spy => spy.mock.calls)]).includes(key)).toBe(
      false,
    );
  });

  it("broadcasts a locally signed transaction and records CONFIRMED", async () => {
    const { key, request, appendLog, run } = harness();
    expect((await run()).outcome).toBe("CONFIRMED");
    expect(request.mock.calls[0]?.[0].method).toBe("eth_sendRawTransaction");
    expect(JSON.stringify(request.mock.calls).includes(key)).toBe(false);
    expect(appendLog).toHaveBeenLastCalledWith(expect.objectContaining({ status: "CONFIRMED", txHash: HASH }));
  });

  it("records SIMULATION_FAILED without broadcasting or logging a raw error", async () => {
    const { key, request, appendLog, run } = harness({ failSimulation: true });
    expect((await run()).outcome).toBe("SIMULATION_FAILED");
    expect(request).not.toHaveBeenCalled();
    expect(JSON.stringify(appendLog.mock.calls).includes(key)).toBe(false);
  });

  it("skips analysis and broadcast when the policy names a different agent", async () => {
    const { request, fetchAnalysis, appendLog, run } = harness({ mismatch: true });
    expect((await run()).outcome).toBe("SKIPPED");
    expect(fetchAnalysis).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
    expect(appendLog).toHaveBeenCalledWith(expect.objectContaining({ reasonCodes: ["AGENT_MISMATCH"] }));
  });
});

describe("browser agent card status", () => {
  const base = {
    agent: USER,
    balance: 1_000_000_000_000_000n,
    policy: { agent: USER, validUntil: NOW + 1 },
    now: NOW,
    running: false,
  };
  it.each([
    [{ agent: undefined }, "no agent"],
    [{ balance: 0n }, "needs gas"],
    [{ policy: undefined }, "needs policy for this agent"],
    [{}, "ready"],
    [{ running: true }, "running"],
    [{ now: NOW + 2 }, "policy expired"],
  ] as const)("derives the status %s", (overrides, expected) => {
    expect(browserAgentStatus({ ...base, ...overrides })).toBe(expected);
  });
});

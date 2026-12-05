import type { AutonomousLogEntry } from "~~/lib/autonomous/types";
import type { AnalysisResult, AnalyzeRequest, BuyParams, RiskProfile } from "~~/lib/types";

/**
 * Autonomous runner logic (ARCHITECTURE.md 10.1, 10.3). One call to runRound = one polling round.
 * No network, no keys, no clock here: everything comes in through RunnerDeps, so it is fully testable.
 * The contract (TradeVault.executeBuyFor) is the final guard; these checks only avoid wasted analyses and gas.
 */

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
const SECONDS_PER_DAY = 86_400;

/** TradeVault.policies(user) plus the daily spend counters, as read from the chain. */
export interface OnchainPolicyState {
  agent: `0x${string}`;
  maxAmountPerTrade: bigint;
  dailyLimit: bigint;
  maxUsdcPerEthX6: bigint;
  maxSlippageBps: number;
  validUntil: number;
  spentToday: bigint;
  spentDay: bigint;
}

export interface RunnerConfig {
  user: `0x${string}`;
  /** Address of the agent wallet this runner signs with. */
  agent: `0x${string}`;
  chainId: number;
  riskProfile: RiskProfile;
  /** Upper bound per trade from the runner side; the policy may lower it. */
  amountInUsdc6: bigint;
  cooldownS: number;
  maxTradesPerRun: number;
}

export interface RunnerState {
  lastTradeAt: number | null;
  tradesThisRun: number;
  /** Last skip reason that was logged; the same reason is not logged again every round. */
  lastSkipReason: string | null;
}

export const initialRunnerState: RunnerState = { lastTradeAt: null, tradesThisRun: 0, lastSkipReason: null };

export type SimulationResult = { ok: true } | { ok: false; errorName: string | null };
export type ReceiptStatus = "success" | "reverted";

export interface RunnerDeps {
  now: () => number;
  readPolicy: (user: `0x${string}`) => Promise<OnchainPolicyState>;
  analyze: (request: AnalyzeRequest) => Promise<AnalysisResult>;
  simulate: (user: `0x${string}`, params: BuyParams) => Promise<SimulationResult>;
  send: (user: `0x${string}`, params: BuyParams) => Promise<`0x${string}`>;
  waitForReceipt: (hash: `0x${string}`) => Promise<ReceiptStatus>;
  appendLog: (entry: AutonomousLogEntry) => Promise<void>;
  /** Optional ENS status publisher called after a CONFIRMED trade; errors never affect the trade outcome. */
  publishStatus?: (status: {
    lastTx: `0x${string}`;
    at: number;
    spentTodayUsdc6: string;
    trades: number;
  }) => Promise<{ status: "published" | "skipped" | "failed"; reason?: string; errorName?: string }>;
  /** Optional safe warning sink (must never receive secrets or URLs). */
  onWarning?: (message: string) => void;
}

export type RoundOutcome =
  "SKIPPED" | "NO_TRADE" | "SIMULATION_FAILED" | "CONFIRMED" | "REVERTED" | "ERROR" | "MAX_TRADES_REACHED";

export interface RoundResult {
  outcome: RoundOutcome;
  state: RunnerState;
  /** true when the runner should exit (MAX_TRADES_PER_RUN reached). */
  stop: boolean;
}

/** Reasons a round is skipped before analysis. Null = the policy allows a trade now. */
export function policySkipReason(
  policy: OnchainPolicyState,
  config: Pick<RunnerConfig, "agent">,
  now: number,
): string | null {
  if (policy.agent.toLowerCase() === ZERO_ADDRESS) return "POLICY_NOT_SET";
  if (policy.agent.toLowerCase() !== config.agent.toLowerCase()) return "AGENT_MISMATCH";
  if (now > policy.validUntil) return "POLICY_EXPIRED";
  if (remainingToday(policy, now) === 0n) return "DAILY_LIMIT_REACHED";
  return null;
}

/** Same day rule as TradeVault: day = timestamp / 1 days; a counter from another day counts as 0. */
export function remainingToday(policy: OnchainPolicyState, now: number): bigint {
  const today = BigInt(Math.floor(now / SECONDS_PER_DAY));
  const spent = policy.spentDay === today ? policy.spentToday : 0n;
  return policy.dailyLimit > spent ? policy.dailyLimit - spent : 0n;
}

/** Trade size: the smallest of runner limit, policy per-trade limit and what is left today. */
export function tradeAmount(config: Pick<RunnerConfig, "amountInUsdc6">, policy: OnchainPolicyState, now: number) {
  const candidates = [config.amountInUsdc6, policy.maxAmountPerTrade, remainingToday(policy, now)];
  return candidates.reduce((min, v) => (v < min ? v : min));
}

/** Defensive check: the proposed params must stay inside the policy (the contract checks this too). */
export function withinPolicy(params: BuyParams, policy: OnchainPolicyState, now: number): boolean {
  return (
    BigInt(params.amountIn) <= policy.maxAmountPerTrade &&
    BigInt(params.amountIn) <= remainingToday(policy, now) &&
    BigInt(params.maxUsdcPerEthX6) <= policy.maxUsdcPerEthX6 &&
    params.maxSlippageBps <= policy.maxSlippageBps
  );
}

function votesOf(analysis: AnalysisResult): AutonomousLogEntry["votes"] {
  const vote = (name: "market" | "risk" | "cost") => analysis.agents.find(a => a.agent === name)?.vote ?? "ABSTAIN";
  return { market: vote("market"), risk: vote("risk"), cost: vote("cost") };
}

function baseEntry(config: RunnerConfig, at: number): AutonomousLogEntry {
  return {
    at,
    user: config.user,
    requestId: null,
    analysisId: null,
    decision: null,
    reasonCodes: [],
    votes: null,
    amountInUsdc6: null,
    status: "NO_TRADE",
    txHash: null,
    message: "",
  };
}

function fromAnalysis(config: RunnerConfig, at: number, analysis: AnalysisResult): AutonomousLogEntry {
  return {
    ...baseEntry(config, at),
    requestId: analysis.requestId,
    analysisId: analysis.analysisId,
    decision: analysis.decision.decision,
    reasonCodes: [...analysis.decision.reasonCodes],
    votes: votesOf(analysis),
    amountInUsdc6: analysis.conditions.amountInUsdc6,
  };
}

const SKIP_MESSAGES: Record<string, string> = {
  POLICY_NOT_SET: "No active policy for this user; waiting.",
  AGENT_MISMATCH: "The policy names a different agent wallet; waiting.",
  POLICY_EXPIRED: "The policy has expired; waiting for a new one.",
  DAILY_LIMIT_REACHED: "Daily limit reached; waiting for the next UTC day.",
};

/** Runs one polling round. Never throws: unexpected errors become an ERROR log entry. */
export async function runRound(config: RunnerConfig, deps: RunnerDeps, state: RunnerState): Promise<RoundResult> {
  const at = deps.now();

  if (state.tradesThisRun >= config.maxTradesPerRun) {
    await deps.appendLog({
      ...baseEntry(config, at),
      status: "NO_TRADE",
      reasonCodes: ["MAX_TRADES_PER_RUN"],
      message: `Stopped after ${config.maxTradesPerRun} trades in this run (demo safety limit).`,
    });
    return { outcome: "MAX_TRADES_REACHED", state, stop: true };
  }

  if (state.lastTradeAt !== null && at - state.lastTradeAt < config.cooldownS) {
    return { outcome: "SKIPPED", state, stop: false };
  }

  let entry: AutonomousLogEntry | null = null;
  // Kept outside try: once a tx is sent, cooldown and trade count must hold even if a later step throws.
  let current: RunnerState = state;
  let sentHash: `0x${string}` | null = null;
  // Set right before send: a send that throws may still have reached the node (lost response, timeout).
  let sendAttempted = false;
  try {
    const policy = await deps.readPolicy(config.user);
    const skip = policySkipReason(policy, config, at);
    if (skip) {
      if (skip !== state.lastSkipReason) {
        await deps.appendLog({
          ...baseEntry(config, at),
          reasonCodes: [skip],
          message: SKIP_MESSAGES[skip] ?? "Waiting.",
        });
      }
      return { outcome: "SKIPPED", state: { ...state, lastSkipReason: skip }, stop: false };
    }
    const next: RunnerState = { ...state, lastSkipReason: null };
    current = next;

    const analysis = await deps.analyze({
      conditions: {
        amountInUsdc6: tradeAmount(config, policy, at).toString(),
        maxUsdcPerEthX6: policy.maxUsdcPerEthX6.toString(),
        riskProfile: config.riskProfile,
        maxSlippageBps: policy.maxSlippageBps,
      },
      userAddress: config.user,
      chainId: config.chainId,
      mode: "autonomous",
    });
    entry = fromAnalysis(config, at, analysis);

    if (analysis.decision.decision !== "PROPOSED" || !analysis.buyParams) {
      await deps.appendLog({ ...entry, status: "NO_TRADE", message: analysis.explanation.text });
      return { outcome: "NO_TRADE", state: next, stop: false };
    }

    const params = analysis.buyParams;
    if (!withinPolicy(params, policy, deps.now())) {
      await deps.appendLog({
        ...entry,
        status: "SIMULATION_FAILED",
        message: "The proposed trade is outside the on-chain policy; nothing was sent.",
      });
      return { outcome: "SIMULATION_FAILED", state: next, stop: false };
    }

    const simulation = await deps.simulate(config.user, params);
    if (!simulation.ok) {
      await deps.appendLog({
        ...entry,
        status: "SIMULATION_FAILED",
        message: `Simulation rejected${simulation.errorName ? `: ${simulation.errorName}` : ""}. Nothing was sent.`,
      });
      return { outcome: "SIMULATION_FAILED", state: next, stop: false };
    }

    // Count the trade and start the cooldown BEFORE sending (security finding O2). If send throws after
    // the node accepted the tx, the next round must not send a second trade straight away. Trade-off: a
    // send that really failed also waits one cooldown; that is the safe side.
    const traded: RunnerState = { ...next, lastTradeAt: at, tradesThisRun: next.tradesThisRun + 1 };
    current = traded;
    sendAttempted = true;
    const txHash = await deps.send(config.user, params);
    sentHash = txHash;
    await deps.appendLog({ ...entry, status: "SUBMITTED", txHash, message: "executeBuyFor sent by the agent wallet." });

    const receipt = await deps.waitForReceipt(txHash);
    const confirmed = receipt === "success";
    const confirmedAt = deps.now();
    await deps.appendLog({
      ...entry,
      at: confirmedAt,
      status: confirmed ? "CONFIRMED" : "REVERTED",
      txHash,
      message: confirmed
        ? "TradeVault executed the swap; WETH went to the user."
        : "The transaction reverted on-chain; no funds moved.",
    });
    if (confirmed && deps.publishStatus) {
      const today = BigInt(Math.floor(confirmedAt / SECONDS_PER_DAY));
      const priorSpent = policy.spentDay === today ? policy.spentToday : 0n;
      const spentTodayAfter = priorSpent + BigInt(params.amountIn);
      try {
        const pub = await deps.publishStatus({
          lastTx: txHash,
          at: confirmedAt,
          spentTodayUsdc6: spentTodayAfter.toString(),
          trades: traded.tradesThisRun,
        });
        if (pub.status === "failed") {
          deps.onWarning?.(`ENS status update failed (${pub.errorName ?? "UnknownError"}); trade remains CONFIRMED.`);
        } else if (pub.status === "skipped" && pub.reason && pub.reason !== "NO_ENS_NAME") {
          deps.onWarning?.(`ENS status update skipped (${pub.reason}); trade remains CONFIRMED.`);
        }
      } catch (pubError) {
        const errName = pubError instanceof Error ? pubError.name : "UnknownError";
        deps.onWarning?.(`ENS status update failed (${errName}); trade remains CONFIRMED.`);
      }
    }
    return { outcome: confirmed ? "CONFIRMED" : "REVERTED", state: traded, stop: false };
  } catch (error) {
    const name = error instanceof Error ? error.name : "UnknownError";
    try {
      await deps.appendLog({
        ...(entry ?? baseEntry(config, at)),
        at: deps.now(),
        status: "ERROR",
        txHash: sentHash,
        message: sentHash
          ? `Sent, but the receipt could not be read (${name}); check the tx link.`
          : sendAttempted
            ? `Sending failed (${name}); the trade may have been sent. Check the agent wallet before the next trade.`
            : `Round failed (${name}); will retry next round.`,
      });
    } catch {
      // The log itself failed; the runner script reports this on stderr.
    }
    return { outcome: "ERROR", state: current, stop: false };
  }
}

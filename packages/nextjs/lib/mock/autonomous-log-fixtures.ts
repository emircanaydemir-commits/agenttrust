import type { AutonomousLogEntry, AutonomousLogResponse } from "~~/lib/autonomous/types";

/**
 * Development-only simulated autonomous log (T28).
 * Used by ActivityLog until GET /api/autonomous/log exists (T26), and always labelled "Simulated log".
 * Nothing here is a real transaction: hashes and ids are placeholders and are never linked to an explorer.
 */

/** Placeholder user used only in fixtures. */
export const FIXTURE_USER = "0x000000000000000000000000000000000000c0de" as const;

const fakeHash = (n: number) => `0x${n.toString(16).padStart(64, "0")}` as const;

/** Builds a simulated log relative to `now` (Unix seconds), newest first, covering every status. */
export function autonomousLogFixture(now: number, user: `0x${string}` = FIXTURE_USER): AutonomousLogResponse {
  const entries: AutonomousLogEntry[] = [
    {
      at: now - 20,
      user,
      requestId: fakeHash(7),
      analysisId: "sim-7",
      decision: "PROPOSED",
      reasonCodes: ["OK"],
      votes: { market: "YES", risk: "YES", cost: "YES" },
      amountInUsdc6: "5000000",
      status: "SUBMITTED",
      txHash: fakeHash(0x7a),
      message: "executeBuyFor sent by the agent wallet, waiting for the receipt.",
    },
    {
      at: now - 80,
      user,
      requestId: null,
      analysisId: "sim-6",
      decision: "NO_TRADE",
      reasonCodes: ["MARKET_REQUIRED"],
      votes: { market: "NO", risk: "YES", cost: "YES" },
      amountInUsdc6: null,
      status: "NO_TRADE",
      txHash: null,
      message: "Autonomous mode needs Market YES; 24h change is outside the band.",
    },
    {
      at: now - 680,
      user,
      requestId: fakeHash(5),
      analysisId: "sim-5",
      decision: "PROPOSED",
      reasonCodes: ["OK"],
      votes: { market: "YES", risk: "YES", cost: "YES" },
      amountInUsdc6: "5000000",
      status: "CONFIRMED",
      txHash: fakeHash(0x5a),
      message: "Bought 0.000105 WETH for 5 USDC through TradeVault.",
    },
    {
      at: now - 740,
      user,
      requestId: fakeHash(4),
      analysisId: "sim-4",
      decision: "PROPOSED",
      reasonCodes: ["OK"],
      votes: { market: "YES", risk: "YES", cost: "YES" },
      amountInUsdc6: "5000000",
      status: "SIMULATION_FAILED",
      txHash: null,
      message: "Simulation rejected: Too little received. Nothing was sent.",
    },
    {
      at: now - 1400,
      user,
      requestId: fakeHash(3),
      analysisId: "sim-3",
      decision: "PROPOSED",
      reasonCodes: ["OK"],
      votes: { market: "YES", risk: "YES", cost: "YES" },
      amountInUsdc6: "5000000",
      status: "REVERTED",
      txHash: fakeHash(0x3a),
      message: "Transaction reverted on-chain: PolicyLimitExceeded (daily limit).",
    },
    {
      at: now - 1460,
      user,
      requestId: null,
      analysisId: "sim-2",
      decision: "NO_TRADE",
      reasonCodes: ["COST_VETO"],
      votes: { market: "YES", risk: "YES", cost: "NO" },
      amountInUsdc6: null,
      status: "NO_TRADE",
      txHash: null,
      message: "Quoted price is above the policy's maximum price.",
    },
    {
      at: now - 1520,
      user,
      requestId: null,
      analysisId: null,
      decision: null,
      reasonCodes: ["MARKET_DATA_UNAVAILABLE"],
      votes: null,
      amountInUsdc6: null,
      status: "ERROR",
      txHash: null,
      message: "Market data unavailable; skipped this round.",
    },
  ];
  return { entries };
}

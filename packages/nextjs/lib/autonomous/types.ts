/**
 * Autonomous runner log format (ARCHITECTURE.md 10.3–10.4).
 * Shared by the T26 runner (writer, GET /api/autonomous/log) and the T28 ActivityLog (reader).
 * Do not change without team approval.
 */
export type AutonomousLogStatus = "NO_TRADE" | "SIMULATION_FAILED" | "SUBMITTED" | "CONFIRMED" | "REVERTED" | "ERROR";
export interface AutonomousLogEntry {
  at: number; // unix saniye
  user: `0x${string}`;
  requestId: `0x${string}` | null;
  analysisId: string | null;
  decision: "PROPOSED" | "NO_TRADE" | null;
  reasonCodes: string[];
  votes: { market: "YES" | "NO" | "ABSTAIN"; risk: "YES" | "NO" | "ABSTAIN"; cost: "YES" | "NO" | "ABSTAIN" } | null;
  amountInUsdc6: string | null;
  status: AutonomousLogStatus;
  txHash: `0x${string}` | null;
  message: string; // kısa İngilizce açıklama, gizli bilgi yok
}
export interface AutonomousLogResponse {
  entries: AutonomousLogEntry[];
} // en yeni en başta

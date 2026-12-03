/**
 * ID helpers.
 * - requestId: bytes32 hex, identifies one trade intent (replay protection in TradeVault).
 *   Kept across re-analysis of the same intent.
 * - analysisId: new for every /api/analyze call.
 */

export type Bytes32 = `0x${string}`;

const BYTES32_RE = /^0x[0-9a-fA-F]{64}$/;

/** Random bytes32 hex string from a CSPRNG (works in Node 20+ and browsers). */
export function newRequestId(): Bytes32 {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
  return `0x${hex}`;
}

/** New unique analysis id (UUID v4). */
export function newAnalysisId(): string {
  return globalThis.crypto.randomUUID();
}

/** True if value is a 0x-prefixed 32-byte hex string. */
export function isBytes32(value: unknown): value is Bytes32 {
  return typeof value === "string" && BYTES32_RE.test(value);
}

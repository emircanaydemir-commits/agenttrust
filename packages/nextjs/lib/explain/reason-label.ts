import { REASON_TEXT } from "~~/lib/explain/templates";

/**
 * T58: readable text for reason codes shown on screen. Stored codes never change; only the display does.
 * Decision codes use REASON_TEXT (lib/explain/templates.ts). Autonomous logs also carry runner codes from
 * lib/autonomous/runner-core.ts (skip reasons and the per-run safety limit), labelled here.
 * An unknown code is shown as it is, never hidden.
 */
const RUNNER_REASON_TEXT: Readonly<Record<string, string>> = {
  POLICY_NOT_SET: "No active agent policy for this wallet.",
  AGENT_MISMATCH: "The policy names a different agent wallet.",
  POLICY_EXPIRED: "The agent policy has expired.",
  DAILY_LIMIT_REACHED: "The daily limit is reached.",
  MAX_TRADES_PER_RUN: "The runner stopped after its maximum number of trades for one run (demo safety limit).",
};

const hasOwn = (record: object, key: string) => Object.prototype.hasOwnProperty.call(record, key);

export function reasonLabel(code: string): string {
  if (hasOwn(REASON_TEXT, code)) return REASON_TEXT[code as keyof typeof REASON_TEXT];
  if (hasOwn(RUNNER_REASON_TEXT, code)) return RUNNER_REASON_TEXT[code];
  return code;
}

/** Readable reasons for a list of codes. "OK" is not a reason and is left out; duplicates appear once. */
export function readableReasons(codes: readonly string[]): string[] {
  return [...new Set(codes.filter(code => code !== "OK"))].map(reasonLabel);
}

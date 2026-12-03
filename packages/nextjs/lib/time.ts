/**
 * Unix-seconds helpers. All AgentTrust times are integer Unix seconds.
 */

/** Current time in whole Unix seconds. */
export function nowUnixSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

/** Convert a Date or millisecond timestamp to whole Unix seconds. */
export function toUnixSeconds(value: Date | number): number {
  const ms = value instanceof Date ? value.getTime() : value;
  return Math.floor(ms / 1000);
}

/** Parse an ISO date string (e.g. CoinGecko `last_updated`) to Unix seconds, or null if invalid. */
export function isoToUnixSeconds(iso: string): number | null {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : Math.floor(ms / 1000);
}

/** Seconds elapsed since `observedAt` (never negative). */
export function ageSeconds(observedAt: number, now: number = nowUnixSeconds()): number {
  return Math.max(0, now - observedAt);
}

/** True if data observed at `observedAt` is older than `maxAgeS`. Future timestamps are treated as fresh. */
export function isStale(observedAt: number, maxAgeS: number, now: number = nowUnixSeconds()): boolean {
  return ageSeconds(observedAt, now) > maxAgeS;
}

/** True if `expiresAt` has passed (expired at exactly `expiresAt`). */
export function isExpired(expiresAt: number, now: number = nowUnixSeconds()): boolean {
  return now >= expiresAt;
}

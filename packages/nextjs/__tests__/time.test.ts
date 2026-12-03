import { afterEach, describe, expect, it, vi } from "vitest";
import { ageSeconds, isExpired, isStale, isoToUnixSeconds, nowUnixSeconds, toUnixSeconds } from "~~/lib/time";

describe("time helpers", () => {
  afterEach(() => vi.useRealTimers());

  it("nowUnixSeconds floors milliseconds", () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_765_000_000_999);
    expect(nowUnixSeconds()).toBe(1_765_000_000);
  });

  it("toUnixSeconds accepts Date and ms", () => {
    expect(toUnixSeconds(new Date(1_765_000_000_500))).toBe(1_765_000_000);
    expect(toUnixSeconds(1_765_000_000_500)).toBe(1_765_000_000);
  });

  it("isoToUnixSeconds parses ISO and rejects garbage", () => {
    expect(isoToUnixSeconds("2026-12-03T17:00:00.000Z")).toBe(Date.UTC(2026, 11, 3, 17) / 1000);
    expect(isoToUnixSeconds("not a date")).toBeNull();
  });

  it("ageSeconds is never negative", () => {
    expect(ageSeconds(100, 160)).toBe(60);
    expect(ageSeconds(200, 160)).toBe(0);
  });

  it("isStale: boundary is inclusive-fresh", () => {
    expect(isStale(1000, 600, 1600)).toBe(false); // exactly 600 s old -> fresh
    expect(isStale(1000, 600, 1601)).toBe(true); // 601 s old -> stale
  });

  it("isExpired: expired at exactly expiresAt", () => {
    expect(isExpired(1090, 1089)).toBe(false);
    expect(isExpired(1090, 1090)).toBe(true);
  });
});

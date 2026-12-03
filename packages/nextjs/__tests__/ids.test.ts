import { describe, expect, it } from "vitest";
import { isBytes32, newAnalysisId, newRequestId } from "~~/lib/ids";

describe("ids", () => {
  it("newRequestId returns bytes32 hex", () => {
    const id = newRequestId();
    expect(id).toMatch(/^0x[0-9a-f]{64}$/);
    expect(isBytes32(id)).toBe(true);
  });

  it("newRequestId is unique", () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newRequestId()));
    expect(ids.size).toBe(1000);
  });

  it("newAnalysisId is a unique UUID", () => {
    const a = newAnalysisId();
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
    expect(newAnalysisId()).not.toBe(a);
  });

  it("isBytes32 rejects wrong shapes", () => {
    expect(isBytes32("0x" + "a".repeat(63))).toBe(false);
    expect(isBytes32("a".repeat(64))).toBe(false);
    expect(isBytes32("0x" + "g".repeat(64))).toBe(false);
    expect(isBytes32(123)).toBe(false);
  });
});

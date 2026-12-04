import { describe, expect, it } from "vitest";
import { isBytes32 } from "~~/lib/ids";
import { defaultConditions, mockAnalysis } from "~~/lib/mock/analysis-fixtures";

describe("mockAnalysis requestId", () => {
  it("gives two consecutive simulated analyses different requestIds", () => {
    const a = mockAnalysis("proposed", defaultConditions, 1_800_000_000);
    const b = mockAnalysis("proposed", defaultConditions, 1_800_000_000);
    expect(isBytes32(a.requestId)).toBe(true);
    expect(isBytes32(b.requestId)).toBe(true);
    expect(a.requestId).not.toBe(b.requestId);
  });

  it("signs exactly the analysis requestId and keeps the simulated label", () => {
    const a = mockAnalysis("proposed", defaultConditions, 1_800_000_000);
    expect(a.buyParams?.requestId).toBe(a.requestId);
    expect(a.market?.source).toBe("mock");
  });
});

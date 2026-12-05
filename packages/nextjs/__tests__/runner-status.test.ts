import { describe, expect, it } from "vitest";
import {
  type PolicyTuple,
  browserAgentRunningBadge,
  deriveRunnerStatus,
  formatDuration,
  policyStatusBadge,
} from "~~/components/agenttrust/autonomous/RunnerStatus";

const AGENT = "0x00000000000000000000000000000000000a9e17" as const;
const ZERO = "0x0000000000000000000000000000000000000000" as const;
const DAY = 86_400;
const now = 20_000 * DAY + 3_600; // 01:00 UTC on day 20000

const policy = (validUntil: number): PolicyTuple => [
  AGENT,
  10_000_000n,
  25_000_000n,
  50_000_000_000n,
  50,
  BigInt(validUntil),
];

describe("deriveRunnerStatus", () => {
  it("reports none when no policy is set or it was revoked", () => {
    expect(deriveRunnerStatus(undefined, 0n, 0n, now).state).toBe("none");
    expect(deriveRunnerStatus([ZERO, 0n, 0n, 0n, 0, 0n], 0n, 0n, now).state).toBe("none");
  });

  it("is active up to and including validUntil, expired one second later (contract uses > validUntil)", () => {
    expect(deriveRunnerStatus(policy(now), 0n, 0n, now).state).toBe("active");
    const expired = deriveRunnerStatus(policy(now - 1), 0n, 0n, now);
    expect(expired.state).toBe("expired");
    if (expired.state !== "none") expect(expired.remainingS).toBe(0);
  });

  it("counts today's spend only when spentDay is the current UTC day", () => {
    const today = BigInt(Math.floor(now / DAY));
    const same = deriveRunnerStatus(policy(now + DAY), 15_000_000n, today, now);
    const stale = deriveRunnerStatus(policy(now + DAY), 15_000_000n, today - 1n, now);
    if (same.state === "none" || stale.state === "none") throw new Error("expected a policy");
    expect(same.spentToday).toBe(15_000_000n);
    expect(same.remainingToday).toBe(10_000_000n);
    expect(stale.spentToday).toBe(0n);
    expect(stale.remainingToday).toBe(25_000_000n);
  });

  it("never reports negative remaining budget", () => {
    const today = BigInt(Math.floor(now / DAY));
    const v = deriveRunnerStatus(policy(now + 60), 30_000_000n, today, now);
    if (v.state === "none") throw new Error("expected a policy");
    expect(v.remainingToday).toBe(0n);
    expect(v.remainingS).toBe(60);
  });
});

describe("formatDuration", () => {
  it("formats compact durations", () => {
    expect(formatDuration(0)).toBe("0s");
    expect(formatDuration(65)).toBe("1m 05s");
    expect(formatDuration(3 * 3600 + 12 * 60)).toBe("3h 12m");
    expect(formatDuration(2 * 86_400 + 3 * 3600)).toBe("2d 3h");
    expect(formatDuration(-5)).toBe("0s");
  });
});

describe("policyStatusBadge & browserAgentRunningBadge (T52)", () => {
  it("maps all four policy states to clear labels and never claims Running", () => {
    expect(policyStatusBadge("active")).toEqual({ label: "Active", className: "badge-success" });
    expect(policyStatusBadge("none")).toEqual({ label: "Not yet active", className: "badge-ghost" });
    expect(policyStatusBadge("expired")).toEqual({ label: "Expired", className: "badge-warning" });
    expect(policyStatusBadge("paused")).toEqual({ label: "Paused", className: "badge-warning" });
  });

  it("shows Browser agent running badge only when the browser agent is actively running", () => {
    expect(browserAgentRunningBadge(false)).toBeNull();
    expect(browserAgentRunningBadge(true)).toEqual({
      label: "Browser agent running",
      className: "badge-primary",
    });
  });
});

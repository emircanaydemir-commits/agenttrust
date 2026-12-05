import { describe, expect, it } from "vitest";
import { AUTONOMOUS_STEPS, deriveAutonomousStep } from "~~/components/agenttrust/autonomous/autonomous-steps";

describe("AUTONOMOUS_STEPS & deriveAutonomousStep", () => {
  it("lists the three autonomous policy steps in order", () => {
    expect(AUTONOMOUS_STEPS).toEqual([
      "Set your limits",
      "Approve USDC and sign the policy",
      "The agent trades only inside them",
    ]);
  });

  it("highlights step 1 when disconnected or before USDC approval", () => {
    expect(deriveAutonomousStep({ connected: false, configured: false, hasApproval: false })).toBe(1);
    expect(deriveAutonomousStep({ connected: false, configured: false, hasApproval: true })).toBe(1);
    expect(deriveAutonomousStep({ connected: true, configured: false, hasApproval: false })).toBe(1);
  });

  it("highlights step 2 after USDC allowance is approved and waiting to sign the policy", () => {
    expect(deriveAutonomousStep({ connected: true, configured: false, hasApproval: true })).toBe(2);
  });

  it("highlights step 3 once an on-chain policy is configured", () => {
    expect(deriveAutonomousStep({ connected: true, configured: true, hasApproval: false })).toBe(3);
    expect(deriveAutonomousStep({ connected: true, configured: true, hasApproval: true })).toBe(3);
  });
});

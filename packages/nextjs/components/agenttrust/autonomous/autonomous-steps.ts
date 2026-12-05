/**
 * T47: 3-step strip for the Autonomous policy page (matches the Manual page step strip).
 * Pure derivation from existing page state — no extra state machine.
 */

export const AUTONOMOUS_STEPS = [
  "Set your limits",
  "Approve USDC and sign the policy",
  "The agent trades only inside them",
] as const;

export type AutonomousStepNumber = 1 | 2 | 3;

export interface AutonomousStepState {
  connected: boolean;
  configured: boolean;
  hasApproval: boolean;
}

/**
 * Derives the current highlighted step on /autonomous:
 * - Step 3 once an on-chain policy is configured
 * - Step 2 after USDC allowance is approved and waiting for the policy signature
 * - Step 1 while disconnected or editing limits before approval
 */
export function deriveAutonomousStep(state: AutonomousStepState): AutonomousStepNumber {
  if (state.configured) return 3;
  if (state.connected && state.hasApproval) return 2;
  return 1;
}

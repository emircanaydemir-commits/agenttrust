/**
 * Security finding O1 (placeholder): the Manual flow shares TradeVault's USDC allowance with the agent policy.
 * The warning is implemented in the next commit; this stub keeps the types so the failing test can land first.
 */
export interface SharedAllowanceInput {
  policyAgent?: string;
  validUntil?: bigint | number;
  now: number;
  allowance?: bigint;
  amountIn: bigint;
}

export function hasActiveAgentPolicy(
  policyAgent: string | undefined,
  validUntil: bigint | number | undefined,
  now: number,
): boolean {
  void policyAgent;
  void validUntil;
  void now;
  return false;
}

export function sharedAllowanceWarning(input: SharedAllowanceInput): string | null {
  void input;
  return null;
}

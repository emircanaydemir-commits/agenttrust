import { formatUnits } from "viem";
import { USDC_DECIMALS } from "~~/lib/constants";

/**
 * Security finding O1: TradeVault has no separate autonomous budget. The policy's "total allowance" is the
 * ERC-20 allowance the user gave TradeVault, and the Manual flow uses the same allowance. ERC-20 `approve`
 * replaces the allowance, it does not add to it. So a Manual approval can raise the agent's budget (approve
 * and then not trade) or use it up (trade). This helper says so before the user approves or signs.
 * Pure: no network, no React.
 */
export interface SharedAllowanceInput {
  /** TradeVault.policies(user).agent; zero address or undefined = no policy. */
  policyAgent?: string;
  /** TradeVault.policies(user).validUntil (unix seconds). */
  validUntil?: bigint | number;
  now: number;
  /** Current USDC allowance from the user to TradeVault; undefined while loading. */
  allowance?: bigint;
  /** USDC (6 decimals) this Manual trade spends. */
  amountIn: bigint;
}

const ZERO_ADDRESS_RE = /^0x0{40}$/i;
const usdc = (v: bigint) => `${formatUnits(v, USDC_DECIMALS)} USDC`;

/** Same expiry rule as TradeVault: a policy is active while now <= validUntil. */
export function hasActiveAgentPolicy(
  policyAgent: string | undefined,
  validUntil: bigint | number | undefined,
  now: number,
): boolean {
  if (!policyAgent || ZERO_ADDRESS_RE.test(policyAgent) || validUntil === undefined) return false;
  return BigInt(now) <= BigInt(validUntil);
}

/** Warning text for the Manual approve/sign step, or null when no agent policy shares the allowance. */
export function sharedAllowanceWarning(input: SharedAllowanceInput): string | null {
  const { policyAgent, validUntil, now, allowance, amountIn } = input;
  if (!hasActiveAgentPolicy(policyAgent, validUntil, now) || allowance === undefined || amountIn <= 0n) return null;
  if (allowance < amountIn) {
    return (
      `Your agent policy uses the same USDC allowance. Approving sets it to ${usdc(amountIn)} and replaces ` +
      `your agent's remaining budget (${usdc(allowance)}). If you approve but do not trade, the agent can spend ` +
      `up to ${usdc(amountIn)}, still inside its per-trade and daily limits.`
    );
  }
  return (
    `Your agent policy uses the same USDC allowance. This trade spends ${usdc(amountIn)} of it, so the agent's ` +
    `remaining budget drops from ${usdc(allowance)} to ${usdc(allowance - amountIn)}.`
  );
}

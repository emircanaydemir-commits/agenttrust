import type { Address } from "viem";
import { type EnsReadClient, verifyAgentIdentity } from "~~/lib/ens/agent-identity";

export const RUNNER_ENS_MISMATCH_MESSAGE = "ENS name does not match the agent wallet";

export type RunnerEnsCheckResult = { checked: false } | { checked: true; name: string; address: Address };

/**
 * Startup guard for the autonomous runner.
 * When `ensName` is omitted, returns `{ checked: false }` without touching the network.
 * When set, resolves the name on Sepolia and throws `"ENS name does not match the agent wallet"`
 * unless it resolves to `agentAddress`.
 */
export async function assertRunnerAgentEns(
  client: Pick<EnsReadClient, "getEnsAddress">,
  ensName: string | undefined,
  agentAddress: Address,
): Promise<RunnerEnsCheckResult> {
  if (!ensName || ensName.trim() === "") {
    return { checked: false };
  }

  const verification = await verifyAgentIdentity(client, ensName, agentAddress);
  if (verification.status !== "verified" || !verification.normalizedName || !verification.resolvedAddress) {
    throw new Error(RUNNER_ENS_MISMATCH_MESSAGE);
  }

  return {
    checked: true,
    name: verification.normalizedName,
    address: verification.resolvedAddress,
  };
}

/**
 * Read-only helper that prepares and simulates ENSv2 `PermissionedResolver.grantSetterRoles`
 * to delegate write access for the `agenttrust.status` text key to the agent wallet.
 *
 * Sends NO transaction, requires NO private key, and prints NO RPC URLs or secrets.
 * Nothing is hardcoded: pass inputs via env or CLI flags.
 *
 * Usage (from packages/nextjs):
 *   RUNNER_AGENT_ENS=agent.example.eth \
 *   ENS_OWNER_ADDRESS=0x... \
 *   ENS_AGENT_ADDRESS=0x... \
 *   yarn tsx --tsconfig tsconfig.json scripts/ens-grant-status-role.ts
 *
 * Or with flags:
 *   yarn tsx --tsconfig tsconfig.json scripts/ens-grant-status-role.ts \
 *     --name agent.example.eth --owner 0x... --agent 0x...
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { type Address, createPublicClient, fallback, getAddress, http, isAddress, zeroAddress } from "viem";
import { sepolia } from "viem/chains";
import { extractContractErrorName } from "~~/lib/contract-errors";
import { normalizeEnsName } from "~~/lib/ens/agent-identity";
import {
  PERMISSIONED_RESOLVER_ABI,
  buildStatusRoleGrantPlan,
  formatCastGrantCommand,
} from "~~/lib/ens/status-publisher";
import { getAlchemyHttpUrl } from "~~/utils/scaffold-eth/networks";

for (const file of [".env.local", ".env"]) {
  const full = path.join(process.cwd(), file);
  if (existsSync(full)) process.loadEnvFile(full);
}

function readFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  if (idx === -1 || idx + 1 >= process.argv.length) return undefined;
  return process.argv[idx + 1];
}

function fail(message: string): never {
  console.error(`[ens-grant] ${message}`);
  process.exit(1);
}

function parseRequiredAddress(raw: string | undefined, label: string): Address {
  const trimmed = raw?.trim() ?? "";
  if (!isAddress(trimmed) || getAddress(trimmed) === zeroAddress) {
    fail(`${label} must be a valid non-zero 0x address.`);
  }
  return getAddress(trimmed);
}

async function main() {
  const rawName = readFlag("--name") ?? process.env.RUNNER_AGENT_ENS;
  const normalizedName = rawName ? normalizeEnsName(rawName) : null;
  if (!normalizedName) {
    fail("Provide a valid ENS name via RUNNER_AGENT_ENS or --name.");
  }

  const owner = parseRequiredAddress(
    readFlag("--owner") ?? process.env.ENS_OWNER_ADDRESS ?? process.env.RUNNER_USER,
    "Owner address (--owner or ENS_OWNER_ADDRESS)",
  );
  const agent = parseRequiredAddress(
    readFlag("--agent") ?? process.env.ENS_AGENT_ADDRESS,
    "Agent address (--agent or ENS_AGENT_ADDRESS)",
  );

  // Never print any RPC URL. Prefers RPC_URL, then Scaffold-ETH Sepolia Alchemy fallback, then public Sepolia RPCs.
  const rpcUrl = process.env.RPC_URL?.trim() || undefined;
  const alchemyUrl = getAlchemyHttpUrl(sepolia.id);
  const urls = [rpcUrl, alchemyUrl, "https://ethereum-sepolia-rpc.publicnode.com", "https://sepolia.drpc.org"].filter(
    (u): u is string => Boolean(u),
  );
  const transports = [...urls.map(u => http(u, { timeout: 15_000, retryCount: 1 })), http()];
  const publicClient = createPublicClient({
    chain: sepolia,
    transport: fallback(transports),
  });

  const resolver = await publicClient.getEnsResolver({ name: normalizedName });
  if (!resolver || !isAddress(resolver) || getAddress(resolver) === zeroAddress) {
    fail(`No resolver found on Sepolia for ${normalizedName}.`);
  }

  const plan = buildStatusRoleGrantPlan(resolver, agent);

  const [hasScopedRole, hasRootRole] = await Promise.all([
    publicClient.readContract({
      address: plan.resolver,
      abi: PERMISSIONED_RESOLVER_ABI,
      functionName: "hasRoles",
      args: [plan.resource, plan.roleBitmap, plan.account],
    }),
    publicClient.readContract({
      address: plan.resolver,
      abi: PERMISSIONED_RESOLVER_ABI,
      functionName: "hasRootRoles",
      args: [plan.roleBitmap, plan.account],
    }),
  ]);

  let simulationSummary: string;
  try {
    const sim = await publicClient.simulateContract({
      address: plan.resolver,
      abi: PERMISSIONED_RESOLVER_ABI,
      functionName: "grantSetterRoles",
      args: [plan.setter, plan.account],
      account: owner,
    });
    simulationSummary = `OK (returnValue=${String(sim.result)})`;
  } catch (error) {
    const contractErr = extractContractErrorName(error);
    const errName = error instanceof Error ? error.name : "UnknownError";
    simulationSummary = `REVERTED (${contractErr ?? errName})`;
  }

  console.log("=== ENSv2 Permissioned Resolver: grantSetterRoles (read-only simulation) ===");
  console.log(`Name:            ${normalizedName}`);
  console.log(`Owner (caller):  ${owner}`);
  console.log(`Agent (account): ${plan.account}`);
  console.log(`Resolver:        ${plan.resolver}`);
  console.log(`Function:        ${plan.functionSignature}`);
  console.log(`Text key:        ${plan.key}`);
  console.log(`Resource (hex):  ${plan.resourceHex}`);
  console.log(`Resource (u256): ${plan.resource.toString()}`);
  console.log(`ROLE_SET_TEXT:   ${plan.roleBitmap.toString()} (1 << 4)`);
  console.log(`Arg 1 (setter, ${plan.setter.length} chars):`);
  console.log(plan.setter);
  console.log(`Arg 2 (account): ${plan.account}`);
  console.log(`Current hasRoles(resource, ROLE_SET_TEXT, agent):     ${String(hasScopedRole)}`);
  console.log(`Current hasRootRoles(ROLE_SET_TEXT, agent):           ${String(hasRootRole)}`);
  console.log(`Simulation (eth_call as owner):                       ${simulationSummary}`);
  console.log("");
  console.log("Command for owner to sign in browser wallet (no private key):");
  console.log(formatCastGrantCommand(plan));
}

main().catch(error => {
  const errName = error instanceof Error ? error.name : "UnknownError";
  fail(`failed (${errName})`);
});

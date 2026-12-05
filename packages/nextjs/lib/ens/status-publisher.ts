import {
  type Address,
  type Hex,
  encodeFunctionData,
  getAddress,
  isAddress,
  keccak256,
  padHex,
  parseAbi,
  toHex,
  zeroAddress,
} from "viem";
import { packetToBytes } from "viem/ens";
import {
  type AgentStatusRecord,
  ENS_TEXT_KEYS,
  normalizeEnsName,
  parseAgentStatusRecord,
} from "~~/lib/ens/agent-identity";

/**
 * T41 (Step 3b): ENSv2 Permissioned Resolver status publishing and on-chain trade verification.
 *
 * Contract ABI, role constant, and resource scheme are verified from the official ENSv2 docs
 * (https://docs.ens.domains/ensv2/permissioned-resolver) and the Sepolia deployment ABI
 * (PermissionedResolverImpl 0x115eb53f0c60696633855f90b138178fb40b2b2c).
 */

export const ROLE_SET_TEXT = 1n << 4n;
export const AGENT_STATUS_TEXT_KEY = ENS_TEXT_KEYS.agentStatus;

export const PERMISSIONED_RESOLVER_ABI = parseAbi([
  "function setText(bytes name, string key, string value)",
  "function grantSetterRoles(bytes setter, address account) returns (bool)",
  "function revokeRoles(uint256 resource, uint256 roleBitmap, address account) returns (bool)",
  "function hasRoles(uint256 resource, uint256 roleBitmap, address account) view returns (bool)",
  "function hasRootRoles(uint256 roleBitmap, address account) view returns (bool)",
]);

/** TradeVault SwapExecuted(address,bytes32,uint256,uint256,uint256,bool) event topic0. */
export const SWAP_EXECUTED_TOPIC = keccak256(toHex("SwapExecuted(address,bytes32,uint256,uint256,uint256,bool)"));

/** DNS-encodes a normalized ENS name into wire-format bytes (`0x...`) for ENSv2 setters. */
export function dnsEncodeEnsName(name: string): Hex {
  const normalized = normalizeEnsName(name);
  if (!normalized) {
    throw new Error("Invalid ENS name.");
  }
  return toHex(packetToBytes(normalized));
}

/**
 * Computes the ENSv2 Permissioned Resolver EAC resource for a text record key:
 * `uint256(keccak256(bytes(key)))`.
 */
export function textKeyResource(key: string): bigint {
  return BigInt(keccak256(toHex(key)));
}

/**
 * Encodes the `setter` calldata passed to `PermissionedResolver.grantSetterRoles(setter, account)`
 * to delegate write access for a single text key. Name and value are ignored by the resolver.
 */
export function encodeGrantTextKeySetter(key: string = AGENT_STATUS_TEXT_KEY): Hex {
  return encodeFunctionData({
    abi: PERMISSIONED_RESOLVER_ABI,
    functionName: "setText",
    args: ["0x", key, ""],
  });
}

export interface StatusRoleGrantPlan {
  resolver: Address;
  functionSignature: "grantSetterRoles(bytes,address)(bool)";
  key: string;
  setter: Hex;
  account: Address;
  resource: bigint;
  resourceHex: Hex;
  roleBitmap: bigint;
}

/**
 * Pure builder for the ENSv2 PermissionedResolver `grantSetterRoles` call that delegates write
 * access for a single text key (`agenttrust.status` by default) to `agentAddress`.
 */
export function buildStatusRoleGrantPlan(
  resolver: Address,
  agentAddress: Address,
  key: string = AGENT_STATUS_TEXT_KEY,
): StatusRoleGrantPlan {
  if (!isAddress(resolver) || getAddress(resolver) === zeroAddress) {
    throw new Error("Invalid resolver address.");
  }
  if (!isAddress(agentAddress) || getAddress(agentAddress) === zeroAddress) {
    throw new Error("Invalid agent address.");
  }
  const resourceHex = keccak256(toHex(key));
  return {
    resolver: getAddress(resolver),
    functionSignature: "grantSetterRoles(bytes,address)(bool)",
    key,
    setter: encodeGrantTextKeySetter(key),
    account: getAddress(agentAddress),
    resource: BigInt(resourceHex),
    resourceHex,
    roleBitmap: ROLE_SET_TEXT,
  };
}

/** Formats a copy-pasteable `cast send --browser` command without embedding any RPC URL or key. */
export function formatCastGrantCommand(plan: StatusRoleGrantPlan): string {
  return (
    `cast send ${plan.resolver} "${plan.functionSignature}" ${plan.setter} ${plan.account} ` +
    `--rpc-url "$RPC_URL" --browser`
  );
}

/** Builds and validates the compact JSON payload written to `agenttrust.status`. */
export function formatAgentStatusPayload(input: {
  lastTx: `0x${string}`;
  at: number;
  spentTodayUsdc6: bigint | string;
  trades: number;
}): string {
  const json = JSON.stringify({
    lastTx: input.lastTx,
    at: input.at,
    spentTodayUsdc6:
      typeof input.spentTodayUsdc6 === "bigint" ? input.spentTodayUsdc6.toString() : input.spentTodayUsdc6,
    trades: input.trades,
  });
  if (!parseAgentStatusRecord(json)) {
    throw new Error("Invalid agent status payload.");
  }
  return json;
}

export interface EnsStatusWriteClient {
  getEnsResolver: (args: { name: string }) => Promise<Address | null>;
  hasSetTextRole: (args: {
    resolver: Address;
    resource: bigint;
    roleBitmap: bigint;
    account: Address;
  }) => Promise<boolean>;
  setText: (args: { resolver: Address; dnsName: Hex; key: string; value: string }) => Promise<`0x${string}`>;
}

export type PublishAgentStatusResult =
  | { status: "skipped"; reason: "NO_ENS_NAME" | "NO_RESOLVER" | "UNAUTHORIZED" }
  | { status: "published"; txHash: `0x${string}`; resolver: Address }
  | { status: "failed"; errorName: string };

/**
 * Publishes the agent's latest confirmed trade summary to its delegated `agenttrust.status`
 * ENS text record via ENSv2 `PermissionedResolver.setText(dnsName, key, value)`.
 * Never throws; never affects the trade result; never logs secrets or URLs.
 */
export async function publishAgentStatus(params: {
  ensName: string | undefined;
  agentAddress: Address;
  payload: AgentStatusRecord;
  client: EnsStatusWriteClient;
}): Promise<PublishAgentStatusResult> {
  const normalized = params.ensName ? normalizeEnsName(params.ensName) : null;
  if (!normalized) {
    return { status: "skipped", reason: "NO_ENS_NAME" };
  }

  try {
    const resolver = await params.client.getEnsResolver({ name: normalized });
    if (!resolver || !isAddress(resolver) || getAddress(resolver) === zeroAddress) {
      return { status: "skipped", reason: "NO_RESOLVER" };
    }
    const checksummedResolver = getAddress(resolver);

    let authorized = false;
    try {
      authorized = await params.client.hasSetTextRole({
        resolver: checksummedResolver,
        resource: textKeyResource(AGENT_STATUS_TEXT_KEY),
        roleBitmap: ROLE_SET_TEXT,
        account: getAddress(params.agentAddress),
      });
    } catch {
      // Resolver does not support ENSv2 EAC `hasRoles` (e.g. legacy resolver) or read failed.
      return { status: "skipped", reason: "UNAUTHORIZED" };
    }

    if (!authorized) {
      return { status: "skipped", reason: "UNAUTHORIZED" };
    }

    const dnsName = dnsEncodeEnsName(normalized);
    const value = formatAgentStatusPayload(params.payload);
    const txHash = await params.client.setText({
      resolver: checksummedResolver,
      dnsName,
      key: AGENT_STATUS_TEXT_KEY,
      value,
    });
    return { status: "published", txHash, resolver: checksummedResolver };
  } catch (error) {
    return { status: "failed", errorName: error instanceof Error ? error.name : "UnknownError" };
  }
}

export interface ReceiptReadClient {
  getTransactionReceipt: (args: { hash: `0x${string}` }) => Promise<{
    status: "success" | "reverted";
    from: Address;
    logs: ReadonlyArray<{ address: Address; topics: readonly Hex[] }>;
  }>;
}

export type ReportedTradeMatchStatus = "matches" | "not_found";

export interface VerifyReportedTradeExpected {
  /** Required: the policy agent address that must have sent `executeBuyFor` (`receipt.from`). */
  agentAddress: Address;
  /** Optional: when a wallet is connected, also require indexed `SwapExecuted.user` (`topics[1]`) to match. */
  userAddress?: Address;
}

/**
 * Verifies whether a tx hash reported by the agent in `agenttrust.status` is a successful
 * transaction submitted by `expected.agentAddress` that emitted `TradeVault.SwapExecuted`
 * on `vaultAddress` (and for `expected.userAddress` when provided).
 */
export async function verifyReportedTradeOnChain(
  client: ReceiptReadClient,
  txHash: `0x${string}`,
  vaultAddress: Address,
  expected: VerifyReportedTradeExpected,
): Promise<ReportedTradeMatchStatus> {
  if (!isAddress(vaultAddress) || getAddress(vaultAddress) === zeroAddress) return "not_found";
  if (!isAddress(expected.agentAddress) || getAddress(expected.agentAddress) === zeroAddress) return "not_found";

  const expectedUserTopic =
    expected.userAddress && isAddress(expected.userAddress) && getAddress(expected.userAddress) !== zeroAddress
      ? padHex(getAddress(expected.userAddress) as Hex, { size: 32 }).toLowerCase()
      : null;

  try {
    const receipt = await client.getTransactionReceipt({ hash: txHash });
    if (receipt.status !== "success") return "not_found";
    if (!isAddress(receipt.from) || getAddress(receipt.from) !== getAddress(expected.agentAddress)) {
      return "not_found";
    }
    const expectedVault = getAddress(vaultAddress);
    const found = receipt.logs.some(log => {
      if (!isAddress(log.address) || getAddress(log.address) !== expectedVault) return false;
      if (log.topics[0]?.toLowerCase() !== SWAP_EXECUTED_TOPIC.toLowerCase()) return false;
      if (expectedUserTopic && log.topics[1]?.toLowerCase() !== expectedUserTopic) return false;
      return true;
    });
    return found ? "matches" : "not_found";
  } catch {
    return "not_found";
  }
}

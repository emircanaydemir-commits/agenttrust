import { type Address, getAddress, isAddress, zeroAddress } from "viem";
import { normalize } from "viem/ens";

/**
 * T41: ENSv2 + ENSIP-26 agent identity helpers (Sepolia).
 * Pure logic with an injectable client interface so unit tests run with zero network calls.
 * Never returns or surfaces raw RPC errors or URLs.
 */

export const ENS_TEXT_KEYS = {
  agentContext: "agent-context",
  agentEndpointWeb: "agent-endpoint[web]",
  agentStatus: "agenttrust.status",
} as const;

export const SEPOLIA_ENS_APP_BASE_URL = "https://sepolia.app.ens.domains";

export interface EnsReadClient {
  getEnsAddress: (args: { name: string }) => Promise<Address | null>;
  getEnsName?: (args: { address: Address }) => Promise<string | null>;
  getEnsText?: (args: { name: string; key: string }) => Promise<string | null>;
}

export interface ResolvedAgentInput {
  address: Address;
  ensName: string | null;
}

export type AgentIdentityStatus = "verified" | "mismatch" | "unresolved";

export interface AgentIdentityVerification {
  status: AgentIdentityStatus;
  normalizedName: string | null;
  resolvedAddress: Address | null;
}

export interface ReverseVerifiedIdentity {
  name: string;
  status: AgentIdentityStatus;
  resolvedAddress: Address | null;
}

export interface AgentStatusRecord {
  lastTx: `0x${string}`;
  at: number;
  spentTodayUsdc6: string;
  trades: number;
}

export interface AgentProfile {
  name: string;
  ensAppUrl: string;
  agentContext: string | null;
  agentEndpointWeb: string | null;
  status: AgentStatusRecord | null;
}

const TX_HASH_RE = /^0x[0-9a-fA-F]{64}$/;
const INTEGER_STRING_RE = /^\d+$/;

/**
 * Returns the UTS-46 normalized ENS name if `input` looks like a valid multi-label ENS name
 * (e.g. `agent.agenttrust.eth`), or `null` otherwise.
 */
export function normalizeEnsName(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed) || /^0x[0-9a-fA-F]{40}$/.test(trimmed)) return null;
  if (trimmed.startsWith(".") || trimmed.endsWith(".") || trimmed.includes("..")) return null;
  const labels = trimmed.split(".");
  if (labels.length < 2) return null;
  const tld = labels[labels.length - 1];
  if (!/^[a-zA-Z]{2,}$/.test(tld)) return null;
  if (labels.some(label => label.length === 0)) return null;
  try {
    const normalized = normalize(trimmed);
    const normLabels = normalized.split(".");
    if (normLabels.length < 2 || normLabels.some(l => l.length === 0)) return null;
    return normalized;
  } catch {
    return null;
  }
}

/** Recognizes ENS names such as `agent.agenttrust.eth` using viem's UTS-46 normalization. */
export function isEnsName(input: string): boolean {
  return normalizeEnsName(input) !== null;
}

/** Sepolia ENS App URL for a normalized ENS name. */
export function sepoliaEnsAppUrl(name: string): string {
  return `${SEPOLIA_ENS_APP_BASE_URL}/${encodeURIComponent(name)}`;
}

/**
 * Accepts either a 0x Ethereum address or a Sepolia ENS name.
 * Addresses are checksummed and returned as-is; ENS names are resolved via `getEnsAddress`.
 */
export async function resolveAgentInput(
  client: Pick<EnsReadClient, "getEnsAddress">,
  input: string,
): Promise<ResolvedAgentInput> {
  const trimmed = input.trim();
  if (isAddress(trimmed)) {
    const checksummed = getAddress(trimmed);
    if (checksummed === zeroAddress) {
      throw new Error("Enter a valid agent address or ENS name.");
    }
    return { address: checksummed, ensName: null };
  }

  const normalized = normalizeEnsName(trimmed);
  if (!normalized) {
    throw new Error("Enter a valid agent address or ENS name.");
  }

  let resolved: Address | null;
  try {
    resolved = await client.getEnsAddress({ name: normalized });
  } catch {
    throw new Error("Could not resolve this ENS name on Sepolia. Try again.");
  }

  if (!resolved || !isAddress(resolved) || getAddress(resolved) === zeroAddress) {
    throw new Error("This name does not point to an address on Sepolia.");
  }

  return { address: getAddress(resolved), ensName: normalized };
}

/**
 * Verifies whether `name` forward-resolves to the exact `onchainAgent` address stored in TradeVault.
 */
export async function verifyAgentIdentity(
  client: Pick<EnsReadClient, "getEnsAddress">,
  name: string,
  onchainAgent: Address,
): Promise<AgentIdentityVerification> {
  const normalized = normalizeEnsName(name);
  if (!normalized || !isAddress(onchainAgent) || getAddress(onchainAgent) === zeroAddress) {
    return { status: "unresolved", normalizedName: normalized, resolvedAddress: null };
  }

  let resolved: Address | null;
  try {
    resolved = await client.getEnsAddress({ name: normalized });
  } catch {
    return { status: "unresolved", normalizedName: normalized, resolvedAddress: null };
  }

  if (!resolved || !isAddress(resolved) || getAddress(resolved) === zeroAddress) {
    return { status: "unresolved", normalizedName: normalized, resolvedAddress: null };
  }

  const checksummedResolved = getAddress(resolved);
  const checksummedOnchain = getAddress(onchainAgent);
  return {
    status: checksummedResolved === checksummedOnchain ? "verified" : "mismatch",
    normalizedName: normalized,
    resolvedAddress: checksummedResolved,
  };
}

/**
 * Reverse-resolves `onchainAgent` via `getEnsName` and forward-verifies it via `verifyAgentIdentity`.
 * Returns `null` when the address has no reverse ENS name set.
 */
export async function resolveReverseVerifiedIdentity(
  client: Pick<EnsReadClient, "getEnsAddress"> & Required<Pick<EnsReadClient, "getEnsName">>,
  onchainAgent: Address,
): Promise<ReverseVerifiedIdentity | null> {
  if (!isAddress(onchainAgent) || getAddress(onchainAgent) === zeroAddress) return null;

  let reverseName: string | null;
  try {
    reverseName = await client.getEnsName({ address: getAddress(onchainAgent) });
  } catch {
    return null;
  }

  if (!reverseName) return null;
  const normalized = normalizeEnsName(reverseName);
  if (!normalized) return null;

  const verification = await verifyAgentIdentity(client, normalized, onchainAgent);
  return {
    name: normalized,
    status: verification.status,
    resolvedAddress: verification.resolvedAddress,
  };
}

/**
 * Resolves and forward-verifies the agent's ENS identity against `onchainAgent`.
 * Prefers a known candidate name (typed by the user in PolicyForm or configured via
 * `RUNNER_AGENT_ENS`) because agent wallets typically do not have a reverse record; falls back
 * to reverse lookup (`getEnsName`) only when no candidate name is provided.
 */
export async function resolveAgentIdentityForDisplay(
  client: Pick<EnsReadClient, "getEnsAddress"> & Partial<Pick<EnsReadClient, "getEnsName">>,
  onchainAgent: Address,
  candidateName?: string | null,
): Promise<ReverseVerifiedIdentity | null> {
  if (!isAddress(onchainAgent) || getAddress(onchainAgent) === zeroAddress) return null;

  const normalizedCandidate = candidateName ? normalizeEnsName(candidateName) : null;
  if (normalizedCandidate) {
    const verification = await verifyAgentIdentity(client, normalizedCandidate, onchainAgent);
    return {
      name: normalizedCandidate,
      status: verification.status,
      resolvedAddress: verification.resolvedAddress,
    };
  }

  if (!client.getEnsName) return null;
  return resolveReverseVerifiedIdentity(
    { getEnsAddress: client.getEnsAddress, getEnsName: client.getEnsName },
    onchainAgent,
  );
}

/** Validates an http(s) endpoint URL from ENSIP-26 text records (rejects javascript: or malformed URLs). */
export function sanitizeEndpointUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/** Parses the JSON stored in the `agenttrust.status` ENS text record. Returns `null` if invalid. */
export function parseAgentStatusRecord(raw: string | null | undefined): AgentStatusRecord | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const data: unknown = JSON.parse(trimmed);
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    const obj = data as Record<string, unknown>;
    if (typeof obj.lastTx !== "string" || !TX_HASH_RE.test(obj.lastTx)) return null;
    if (typeof obj.at !== "number" || !Number.isSafeInteger(obj.at) || obj.at <= 0) return null;
    if (typeof obj.spentTodayUsdc6 !== "string" || !INTEGER_STRING_RE.test(obj.spentTodayUsdc6)) return null;
    if (typeof obj.trades !== "number" || !Number.isSafeInteger(obj.trades) || obj.trades < 0) return null;
    return {
      lastTx: obj.lastTx as `0x${string}`,
      at: obj.at,
      spentTodayUsdc6: obj.spentTodayUsdc6,
      trades: obj.trades,
    };
  } catch {
    return null;
  }
}

async function safeGetText(
  client: Required<Pick<EnsReadClient, "getEnsText">>,
  name: string,
  key: string,
): Promise<string | null> {
  try {
    const value = await client.getEnsText({ name, key });
    const trimmed = value?.trim() ?? "";
    return trimmed.length > 0 ? trimmed : null;
  } catch {
    return null;
  }
}

/**
 * Reads ENSIP-26 agent text records (`agent-context`, `agent-endpoint[web]`) plus the agent's
 * self-reported status record (`agenttrust.status`). Missing or empty records become `null`.
 */
export async function readAgentProfile(
  client: Required<Pick<EnsReadClient, "getEnsText">>,
  name: string,
): Promise<AgentProfile | null> {
  const normalized = normalizeEnsName(name);
  if (!normalized) return null;

  const [contextRaw, endpointRaw, statusRaw] = await Promise.all([
    safeGetText(client, normalized, ENS_TEXT_KEYS.agentContext),
    safeGetText(client, normalized, ENS_TEXT_KEYS.agentEndpointWeb),
    safeGetText(client, normalized, ENS_TEXT_KEYS.agentStatus),
  ]);

  return {
    name: normalized,
    ensAppUrl: sepoliaEnsAppUrl(normalized),
    agentContext: contextRaw,
    agentEndpointWeb: sanitizeEndpointUrl(endpointRaw),
    status: parseAgentStatusRecord(statusRaw),
  };
}

/** True when at least one real ENS text record is present for the agent profile box. */
export function hasAgentProfileData(profile: AgentProfile | null | undefined): boolean {
  if (!profile) return false;
  return Boolean(profile.agentContext || profile.agentEndpointWeb || profile.status);
}

/** Shortens an address for display: `0x58aA…22D5`. */
export function shortAddress(address: Address): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

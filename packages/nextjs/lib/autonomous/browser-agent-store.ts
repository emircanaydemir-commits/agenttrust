import type { AutonomousLogEntry } from "./types";
import { type Hex, isHex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

export type BrowserAgentScope = { user: Hex; chainId: number };
export type AgentStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function browserAgentStorageKey({ user, chainId }: BrowserAgentScope) {
  return `agenttrust:browser-agent:v1:${chainId}:${user.toLowerCase()}`;
}

export function loadBrowserAgent(storage: AgentStorage, scope: BrowserAgentScope): Hex | null {
  const key = storage.getItem(browserAgentStorageKey(scope));
  if (!key || !isHex(key, { strict: true }) || key.length !== 66) return null;
  try {
    privateKeyToAccount(key);
    return key;
  } catch {
    return null;
  }
}

export function createBrowserAgent(storage: AgentStorage, scope: BrowserAgentScope): Hex {
  const existing = loadBrowserAgent(storage, scope);
  if (existing) return existing;
  const key = generatePrivateKey();
  storage.setItem(browserAgentStorageKey(scope), key);
  return key;
}

export function deleteBrowserAgent(storage: AgentStorage, scope: BrowserAgentScope, key: Hex) {
  if (loadBrowserAgent(storage, scope) === key) storage.removeItem(browserAgentStorageKey(scope));
}

const logKey = (scope: BrowserAgentScope) => `${browserAgentStorageKey(scope)}:rounds`;
const STATUSES = new Set(["NO_TRADE", "SIMULATION_FAILED", "SUBMITTED", "CONFIRMED", "REVERTED", "ERROR"]);
const VOTES = new Set(["YES", "NO", "ABSTAIN"]);

function isRound(value: unknown): value is AutonomousLogEntry {
  if (!value || typeof value !== "object") return false;
  const entry = value as Partial<AutonomousLogEntry>;
  return (
    typeof entry.at === "number" &&
    Number.isSafeInteger(entry.at) &&
    entry.at >= 0 &&
    entry.at <= 8_640_000_000_000 &&
    Array.isArray(entry.reasonCodes) &&
    entry.reasonCodes.every(code => typeof code === "string") &&
    typeof entry.message === "string" &&
    STATUSES.has(entry.status ?? "") &&
    (entry.decision === null || entry.decision === "PROPOSED" || entry.decision === "NO_TRADE") &&
    (entry.txHash === null || (typeof entry.txHash === "string" && /^0x[0-9a-fA-F]{64}$/.test(entry.txHash))) &&
    (entry.votes === null ||
      Boolean(
        entry.votes && VOTES.has(entry.votes.market) && VOTES.has(entry.votes.risk) && VOTES.has(entry.votes.cost),
      ))
  );
}

export function loadBrowserRounds(storage: AgentStorage, scope: BrowserAgentScope): AutonomousLogEntry[] {
  try {
    const data: unknown = JSON.parse(storage.getItem(logKey(scope)) ?? "[]");
    return Array.isArray(data) ? data.filter(isRound).slice(0, 50) : [];
  } catch {
    return [];
  }
}

export function saveBrowserRounds(storage: AgentStorage, scope: BrowserAgentScope, entries: AutonomousLogEntry[]) {
  storage.setItem(logKey(scope), JSON.stringify(entries.slice(0, 50)));
}

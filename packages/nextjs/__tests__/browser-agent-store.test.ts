import { privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vitest";
import {
  browserAgentStorageKey,
  createBrowserAgent,
  deleteBrowserAgent,
  loadBrowserAgent,
} from "~~/lib/autonomous/browser-agent-store";

const scope = { user: `0x${"11".repeat(20)}` as const, chainId: 11155111 };

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (name: string) => data.get(name) ?? null,
    setItem: (name: string, value: string) => void data.set(name, value),
    removeItem: (name: string) => void data.delete(name),
  };
}

describe("browser agent storage", () => {
  it("creates, reloads and deletes the same signing account", () => {
    const storage = memoryStorage();
    const key = createBrowserAgent(storage, scope);
    expect(privateKeyToAccount(key).address).toMatch(/^0x[0-9a-fA-F]{40}$/);
    expect(loadBrowserAgent(storage, scope) === key).toBe(true);
    expect(createBrowserAgent(storage, scope) === key).toBe(true);
    deleteBrowserAgent(storage, scope, key);
    expect(loadBrowserAgent(storage, scope)).toBeNull();
  });

  it("isolates accounts and networks", () => {
    const storage = memoryStorage();
    createBrowserAgent(storage, scope);
    expect(loadBrowserAgent(storage, { ...scope, user: `0x${"22".repeat(20)}` })).toBeNull();
    expect(loadBrowserAgent(storage, { ...scope, chainId: 31337 })).toBeNull();
  });

  it("ignores malformed or invalid stored keys", () => {
    const storage = memoryStorage();
    for (const value of ["invalid", `0x${"ff".repeat(32)}`]) {
      storage.setItem(browserAgentStorageKey(scope), value);
      expect(loadBrowserAgent(storage, scope)).toBeNull();
    }
  });
});

import { type Address, zeroAddress } from "viem";
import { describe, expect, it, vi } from "vitest";
import {
  ENS_TEXT_KEYS,
  type EnsReadClient,
  hasAgentProfileData,
  isEnsName,
  normalizeEnsName,
  parseAgentStatusRecord,
  readAgentProfile,
  resolveAgentIdentityForDisplay,
  resolveAgentInput,
  resolveReverseVerifiedIdentity,
  sanitizeEndpointUrl,
  sepoliaEnsAppUrl,
  shortAddress,
  verifyAgentIdentity,
} from "~~/lib/ens/agent-identity";

const AGENT_ADDR = "0x58aAb78686218ab0Df43DC5D9F6eF9428d2822D5" as Address;
const OTHER_ADDR = "0x1CBA7da7EF26fA520D78f769241A884D9a90666a" as Address;
const SAMPLE_TX = "0xd8a7dfa541943db0c64eaf1a933d1eb0a71c928c8cf8f3a97e43916a49b84e9e" as const;

describe("isEnsName / normalizeEnsName", () => {
  it("accepts valid ENS names and normalizes case", () => {
    expect(isEnsName("agent.agenttrust.eth")).toBe(true);
    expect(isEnsName("AgentTrust.ETH")).toBe(true);
    expect(normalizeEnsName("  Agent.AgentTrust.ETH  ")).toBe("agent.agenttrust.eth");
  });

  it("rejects Ethereum addresses, bare labels, whitespace, and malformed names", () => {
    expect(isEnsName(AGENT_ADDR)).toBe(false);
    expect(isEnsName("")).toBe(false);
    expect(isEnsName("agent")).toBe(false);
    expect(isEnsName(".eth")).toBe(false);
    expect(isEnsName("agent..eth")).toBe(false);
    expect(isEnsName("agent.eth.")).toBe(false);
    expect(isEnsName("bad label.eth")).toBe(false);
    expect(isEnsName("agent.123")).toBe(false);
    expect(isEnsName("bad\u0000name.eth")).toBe(false);
  });
});

describe("resolveAgentInput", () => {
  it("returns checksummed address as-is without calling getEnsAddress", async () => {
    const getEnsAddress = vi.fn();
    const res = await resolveAgentInput({ getEnsAddress }, AGENT_ADDR.toLowerCase());
    expect(res).toEqual({ address: AGENT_ADDR, ensName: null });
    expect(getEnsAddress).not.toHaveBeenCalled();
  });

  it("rejects the zero address and invalid inputs", async () => {
    const getEnsAddress = vi.fn();
    await expect(resolveAgentInput({ getEnsAddress }, zeroAddress)).rejects.toThrow(
      "Enter a valid agent address or ENS name.",
    );
    await expect(resolveAgentInput({ getEnsAddress }, "not-an-address")).rejects.toThrow(
      "Enter a valid agent address or ENS name.",
    );
    expect(getEnsAddress).not.toHaveBeenCalled();
  });

  it("resolves a valid ENS name through the injected client", async () => {
    const getEnsAddress = vi.fn().mockResolvedValue(AGENT_ADDR.toLowerCase());
    const res = await resolveAgentInput({ getEnsAddress }, "Agent.AgentTrust.eth");
    expect(getEnsAddress).toHaveBeenCalledWith({ name: "agent.agenttrust.eth" });
    expect(res).toEqual({ address: AGENT_ADDR, ensName: "agent.agenttrust.eth" });
  });

  it("throws a clear Sepolia message when the name does not resolve", async () => {
    const getEnsAddress = vi.fn().mockResolvedValue(null);
    await expect(resolveAgentInput({ getEnsAddress }, "missing.agenttrust.eth")).rejects.toThrow(
      "This name does not point to an address on Sepolia.",
    );
  });

  it("treats a zero-address resolution as unresolved", async () => {
    const getEnsAddress = vi.fn().mockResolvedValue(zeroAddress);
    await expect(resolveAgentInput({ getEnsAddress }, "zero.agenttrust.eth")).rejects.toThrow(
      "This name does not point to an address on Sepolia.",
    );
  });

  it("never leaks raw RPC URLs or internal error messages", async () => {
    const getEnsAddress = vi.fn().mockRejectedValue(new Error("HTTP 500 at https://secret-rpc.example/key123"));
    try {
      await resolveAgentInput({ getEnsAddress }, "agent.agenttrust.eth");
      throw new Error("expected failure");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).not.toContain("secret-rpc");
      expect(msg).not.toContain("key123");
      expect(msg).toContain("Sepolia");
    }
  });
});

describe("verifyAgentIdentity", () => {
  it("returns verified when forward resolution matches the on-chain policy agent", async () => {
    const getEnsAddress = vi.fn().mockResolvedValue(AGENT_ADDR);
    const res = await verifyAgentIdentity({ getEnsAddress }, "agent.agenttrust.eth", AGENT_ADDR);
    expect(res).toEqual({
      status: "verified",
      normalizedName: "agent.agenttrust.eth",
      resolvedAddress: AGENT_ADDR,
    });
  });

  it("returns mismatch when forward resolution points to a different address", async () => {
    const getEnsAddress = vi.fn().mockResolvedValue(OTHER_ADDR);
    const res = await verifyAgentIdentity({ getEnsAddress }, "agent.agenttrust.eth", AGENT_ADDR);
    expect(res).toEqual({
      status: "mismatch",
      normalizedName: "agent.agenttrust.eth",
      resolvedAddress: OTHER_ADDR,
    });
  });

  it("returns unresolved when forward resolution returns null or throws", async () => {
    const nullClient = { getEnsAddress: vi.fn().mockResolvedValue(null) };
    expect(await verifyAgentIdentity(nullClient, "agent.agenttrust.eth", AGENT_ADDR)).toEqual({
      status: "unresolved",
      normalizedName: "agent.agenttrust.eth",
      resolvedAddress: null,
    });

    const errClient = { getEnsAddress: vi.fn().mockRejectedValue(new Error("rpc down")) };
    expect(await verifyAgentIdentity(errClient, "agent.agenttrust.eth", AGENT_ADDR)).toEqual({
      status: "unresolved",
      normalizedName: "agent.agenttrust.eth",
      resolvedAddress: null,
    });
  });
});

describe("resolveReverseVerifiedIdentity", () => {
  it("returns null when no reverse record exists", async () => {
    const client = {
      getEnsName: vi.fn().mockResolvedValue(null),
      getEnsAddress: vi.fn(),
    };
    expect(await resolveReverseVerifiedIdentity(client, AGENT_ADDR)).toBeNull();
    expect(client.getEnsAddress).not.toHaveBeenCalled();
  });

  it("returns verified when reverse and forward records agree", async () => {
    const client = {
      getEnsName: vi.fn().mockResolvedValue("agent.agenttrust.eth"),
      getEnsAddress: vi.fn().mockResolvedValue(AGENT_ADDR),
    };
    expect(await resolveReverseVerifiedIdentity(client, AGENT_ADDR)).toEqual({
      name: "agent.agenttrust.eth",
      status: "verified",
      resolvedAddress: AGENT_ADDR,
    });
  });

  it("flags mismatch when reverse name forward-resolves elsewhere", async () => {
    const client = {
      getEnsName: vi.fn().mockResolvedValue("spoof.eth"),
      getEnsAddress: vi.fn().mockResolvedValue(OTHER_ADDR),
    };
    expect(await resolveReverseVerifiedIdentity(client, AGENT_ADDR)).toEqual({
      name: "spoof.eth",
      status: "mismatch",
      resolvedAddress: OTHER_ADDR,
    });
  });
});

describe("readAgentProfile & helpers", () => {
  it("reads ENSIP-26 records and agenttrust.status JSON", async () => {
    const statusJson = JSON.stringify({
      lastTx: SAMPLE_TX,
      at: 1_796_400_000,
      spentTodayUsdc6: "5000000",
      trades: 1,
    });
    const records: Record<string, string> = {
      [ENS_TEXT_KEYS.agentContext]: "Autonomous USDC->WETH buyer guarded by TradeVault.",
      [ENS_TEXT_KEYS.agentEndpointWeb]: "https://agenttrust.example.com/",
      [ENS_TEXT_KEYS.agentStatus]: statusJson,
    };
    const client: Required<Pick<EnsReadClient, "getEnsText">> = {
      getEnsText: vi.fn().mockImplementation(async ({ key }) => records[key] ?? null),
    };

    const profile = await readAgentProfile(client, "Agent.AgentTrust.eth");
    expect(profile).toEqual({
      name: "agent.agenttrust.eth",
      ensAppUrl: sepoliaEnsAppUrl("agent.agenttrust.eth"),
      agentContext: "Autonomous USDC->WETH buyer guarded by TradeVault.",
      agentEndpointWeb: "https://agenttrust.example.com/",
      status: {
        lastTx: SAMPLE_TX,
        at: 1_796_400_000,
        spentTodayUsdc6: "5000000",
        trades: 1,
      },
    });
    expect(hasAgentProfileData(profile)).toBe(true);
  });

  it("skips empty text records, rejects unsafe endpoint URLs, and tolerates malformed status JSON", async () => {
    const records: Record<string, string | null> = {
      [ENS_TEXT_KEYS.agentContext]: "   ",
      [ENS_TEXT_KEYS.agentEndpointWeb]: "javascript:alert(1)",
      [ENS_TEXT_KEYS.agentStatus]: "{not json",
    };
    const client: Required<Pick<EnsReadClient, "getEnsText">> = {
      getEnsText: vi.fn().mockImplementation(async ({ key }) => records[key] ?? null),
    };

    const profile = await readAgentProfile(client, "agent.agenttrust.eth");
    expect(profile).toEqual({
      name: "agent.agenttrust.eth",
      ensAppUrl: "https://sepolia.app.ens.domains/agent.agenttrust.eth",
      agentContext: null,
      agentEndpointWeb: null,
      status: null,
    });
    expect(hasAgentProfileData(profile)).toBe(false);
  });

  it("validates endpoint URLs and status records strictly", () => {
    expect(sanitizeEndpointUrl("https://agenttrust.vercel.app")).toBe("https://agenttrust.vercel.app/");
    expect(sanitizeEndpointUrl("ftp://invalid.example")).toBeNull();
    expect(
      parseAgentStatusRecord(JSON.stringify({ lastTx: "0x1234", at: 100, spentTodayUsdc6: "0", trades: 0 })),
    ).toBeNull();
    expect(
      parseAgentStatusRecord(JSON.stringify({ lastTx: SAMPLE_TX, at: -1, spentTodayUsdc6: "0", trades: 0 })),
    ).toBeNull();
    expect(shortAddress(AGENT_ADDR)).toBe("0x58aA…22D5");
  });
});

describe("resolveAgentIdentityForDisplay", () => {
  it("forward-verifies a candidate name without requiring a reverse record", async () => {
    const client = {
      getEnsAddress: vi.fn().mockResolvedValue(AGENT_ADDR),
      getEnsName: vi.fn().mockResolvedValue(null),
    };
    expect(await resolveAgentIdentityForDisplay(client, AGENT_ADDR, "Agent.AgentTrust.eth")).toEqual({
      name: "agent.agenttrust.eth",
      status: "verified",
      resolvedAddress: AGENT_ADDR,
    });
    expect(client.getEnsName).not.toHaveBeenCalled();
  });

  it("reports mismatch when candidate name resolves to a different address", async () => {
    const client = {
      getEnsAddress: vi.fn().mockResolvedValue(OTHER_ADDR),
      getEnsName: vi.fn().mockResolvedValue(null),
    };
    expect(await resolveAgentIdentityForDisplay(client, AGENT_ADDR, "agent.agenttrust.eth")).toEqual({
      name: "agent.agenttrust.eth",
      status: "mismatch",
      resolvedAddress: OTHER_ADDR,
    });
  });

  it("falls back to reverse lookup only when no candidate name is provided, and returns null when none exists", async () => {
    const noRev = {
      getEnsAddress: vi.fn(),
      getEnsName: vi.fn().mockResolvedValue(null),
    };
    expect(await resolveAgentIdentityForDisplay(noRev, AGENT_ADDR, null)).toBeNull();
    expect(noRev.getEnsName).toHaveBeenCalledWith({ address: AGENT_ADDR });
  });
});

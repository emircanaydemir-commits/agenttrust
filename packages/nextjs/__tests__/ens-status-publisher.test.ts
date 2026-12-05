import { type Address, type Hex, decodeFunctionData, getAddress, zeroAddress } from "viem";
import { describe, expect, it, vi } from "vitest";
import {
  AGENT_STATUS_TEXT_KEY,
  type EnsStatusWriteClient,
  PERMISSIONED_RESOLVER_ABI,
  ROLE_SET_TEXT,
  SWAP_EXECUTED_TOPIC,
  dnsEncodeEnsName,
  encodeGrantTextKeySetter,
  formatAgentStatusPayload,
  publishAgentStatus,
  textKeyResource,
  verifyReportedTradeOnChain,
} from "~~/lib/ens/status-publisher";

const AGENT = "0x58aAb78686218ab0Df43DC5D9F6eF9428d2822D5" as Address;
const RESOLVER = "0x115eb53f0c60696633855f90b138178fb40b2b2c" as Address;
const VAULT = "0x2EC3A3051b8B9aC488d145a0B8c8Da100318Ec97" as Address;
const TRADE_TX = "0xd8a7dfa541943db0c64eaf1a933d1eb0a71c928c8cf8f3a97e43916a49b84e9e" as const;
const WRITE_TX = `0x${"cd".repeat(32)}` as const;

const payload = {
  lastTx: TRADE_TX,
  at: 1_796_400_000,
  spentTodayUsdc6: "5000000",
  trades: 1,
};

describe("ENSv2 Permissioned Resolver helpers", () => {
  it("DNS-encodes normalized names in wire format", () => {
    // 5 'a''g''e''n''t' 3 'e''t''h' 0
    expect(dnsEncodeEnsName("Agent.ETH")).toBe("0x056167656e740365746800");
    expect(() => dnsEncodeEnsName("not valid")).toThrow();
  });

  it("computes ROLE_SET_TEXT = 1n << 4n and deterministic key resource", () => {
    expect(ROLE_SET_TEXT).toBe(16n);
    const res1 = textKeyResource(AGENT_STATUS_TEXT_KEY);
    const res2 = textKeyResource("agenttrust.status");
    expect(res1).toBe(res2);
    expect(res1 > 0n).toBe(true);
  });

  it("encodes setText('0x', 'agenttrust.status', '') for grantSetterRoles", () => {
    const setter = encodeGrantTextKeySetter();
    const decoded = decodeFunctionData({ abi: PERMISSIONED_RESOLVER_ABI, data: setter });
    expect(decoded.functionName).toBe("setText");
    expect(decoded.args).toEqual(["0x", "agenttrust.status", ""]);
  });

  it("formats and validates the agenttrust.status JSON payload", () => {
    const json = formatAgentStatusPayload({ ...payload, spentTodayUsdc6: 5_000_000n });
    expect(JSON.parse(json)).toEqual(payload);
    expect(() =>
      formatAgentStatusPayload({ lastTx: "0x1234" as `0x${string}`, at: 100, spentTodayUsdc6: 0n, trades: 0 }),
    ).toThrow();
  });
});

describe("publishAgentStatus", () => {
  function mockClient(over: Partial<EnsStatusWriteClient> = {}): EnsStatusWriteClient {
    return {
      getEnsResolver: vi.fn().mockResolvedValue(RESOLVER),
      hasSetTextRole: vi.fn().mockResolvedValue(true),
      setText: vi.fn().mockResolvedValue(WRITE_TX),
      ...over,
    };
  }

  it("skips without any RPC calls when RUNNER_AGENT_ENS is not set", async () => {
    const client = mockClient();
    const res = await publishAgentStatus({ ensName: undefined, agentAddress: AGENT, payload, client });
    expect(res).toEqual({ status: "skipped", reason: "NO_ENS_NAME" });
    expect(client.getEnsResolver).not.toHaveBeenCalled();
    expect(client.setText).not.toHaveBeenCalled();
  });

  it("skips cleanly when the name has no resolver", async () => {
    const client = mockClient({ getEnsResolver: vi.fn().mockResolvedValue(zeroAddress) });
    const res = await publishAgentStatus({ ensName: "agent.agenttrust.eth", agentAddress: AGENT, payload, client });
    expect(res).toEqual({ status: "skipped", reason: "NO_RESOLVER" });
    expect(client.setText).not.toHaveBeenCalled();
  });

  it("skips without calling setText when the agent lacks delegated ROLE_SET_TEXT for agenttrust.status", async () => {
    const client = mockClient({ hasSetTextRole: vi.fn().mockResolvedValue(false) });
    const res = await publishAgentStatus({ ensName: "agent.agenttrust.eth", agentAddress: AGENT, payload, client });
    expect(res).toEqual({ status: "skipped", reason: "UNAUTHORIZED" });
    expect(client.hasSetTextRole).toHaveBeenCalledWith({
      resolver: expect.stringMatching(/^0x[0-9a-fA-F]{40}$/),
      resource: textKeyResource(AGENT_STATUS_TEXT_KEY),
      roleBitmap: ROLE_SET_TEXT,
      account: AGENT,
    });
    expect(client.setText).not.toHaveBeenCalled();
  });

  it("publishes JSON payload with DNS-encoded name when delegated role is held", async () => {
    const client = mockClient();
    const res = await publishAgentStatus({ ensName: "Agent.ETH", agentAddress: AGENT, payload, client });
    expect(res).toEqual({
      status: "published",
      txHash: WRITE_TX,
      resolver: getAddress(RESOLVER),
    });
    expect(client.setText).toHaveBeenCalledWith({
      resolver: getAddress(RESOLVER),
      dnsName: "0x056167656e740365746800",
      key: "agenttrust.status",
      value: JSON.stringify(payload),
    });
  });

  it("never throws and never exposes secret messages when setText fails", async () => {
    const client = mockClient({
      setText: vi.fn().mockRejectedValue(new TypeError("failed https://rpc.secret/key")),
    });
    const res = await publishAgentStatus({ ensName: "agent.agenttrust.eth", agentAddress: AGENT, payload, client });
    expect(res).toEqual({ status: "failed", errorName: "TypeError" });
  });
});

describe("verifyReportedTradeOnChain", () => {
  it("returns matches when the receipt succeeded and emitted TradeVault.SwapExecuted", async () => {
    const client = {
      getTransactionReceipt: vi.fn().mockResolvedValue({
        status: "success" as const,
        logs: [{ address: VAULT.toLowerCase() as Address, topics: [SWAP_EXECUTED_TOPIC as Hex] }],
      }),
    };
    expect(await verifyReportedTradeOnChain(client, TRADE_TX, VAULT)).toBe("matches");
  });

  it("returns not_found when receipt reverted, came from another contract, or fails to load", async () => {
    const reverted = {
      getTransactionReceipt: vi.fn().mockResolvedValue({
        status: "reverted" as const,
        logs: [{ address: VAULT, topics: [SWAP_EXECUTED_TOPIC as Hex] }],
      }),
    };
    expect(await verifyReportedTradeOnChain(reverted, TRADE_TX, VAULT)).toBe("not_found");

    const wrongContract = {
      getTransactionReceipt: vi.fn().mockResolvedValue({
        status: "success" as const,
        logs: [{ address: AGENT, topics: [SWAP_EXECUTED_TOPIC as Hex] }],
      }),
    };
    expect(await verifyReportedTradeOnChain(wrongContract, TRADE_TX, VAULT)).toBe("not_found");

    const missing = {
      getTransactionReceipt: vi.fn().mockRejectedValue(new Error("tx not found")),
    };
    expect(await verifyReportedTradeOnChain(missing, TRADE_TX, VAULT)).toBe("not_found");
  });
});

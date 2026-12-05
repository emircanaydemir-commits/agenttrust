import { type Address, type Hex, decodeFunctionData, getAddress, padHex, zeroAddress } from "viem";
import { describe, expect, it, vi } from "vitest";
import {
  AGENT_STATUS_TEXT_KEY,
  type EnsStatusWriteClient,
  PERMISSIONED_RESOLVER_ABI,
  ROLE_SET_TEXT,
  SWAP_EXECUTED_TOPIC,
  buildStatusRoleGrantPlan,
  dnsEncodeEnsName,
  encodeGrantTextKeySetter,
  formatAgentStatusPayload,
  formatCastGrantCommand,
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

  it("encodes exact 458-char setText('0x', 'agenttrust.status', '') calldata for grantSetterRoles", () => {
    const EXPECTED_SETTER_HEX =
      "0xc7279f88" +
      "0000000000000000000000000000000000000000000000000000000000000060" +
      "0000000000000000000000000000000000000000000000000000000000000080" +
      "00000000000000000000000000000000000000000000000000000000000000c0" +
      "0000000000000000000000000000000000000000000000000000000000000000" +
      "0000000000000000000000000000000000000000000000000000000000000011" +
      "6167656e7474727573742e737461747573000000000000000000000000000000" +
      "0000000000000000000000000000000000000000000000000000000000000000";
    expect(EXPECTED_SETTER_HEX).toHaveLength(458);

    const setter = encodeGrantTextKeySetter();
    expect(setter).toBe(EXPECTED_SETTER_HEX);
    expect(setter).toHaveLength(458);

    const decoded = decodeFunctionData({ abi: PERMISSIONED_RESOLVER_ABI, data: setter });
    expect(decoded.functionName).toBe("setText");
    expect(decoded.args).toEqual(["0x", "agenttrust.status", ""]);
  });

  it("builds a complete grant plan and safe cast command without secrets or RPC URLs", () => {
    const plan = buildStatusRoleGrantPlan(RESOLVER, AGENT);
    expect(plan.resolver).toBe(getAddress(RESOLVER));
    expect(plan.account).toBe(AGENT);
    expect(plan.key).toBe("agenttrust.status");
    expect(plan.roleBitmap).toBe(16n);
    expect(plan.resourceHex).toBe("0xcdc059379d21b8d56dc26678d825ae7e2a8358b7c07c09aaf569163224a03711");
    expect(plan.resource).toBe(93063984350776892682149199983131229637320718334706948231870114058937688930065n);
    expect(plan.setter).toHaveLength(458);

    const cmd = formatCastGrantCommand(plan);
    expect(cmd).toContain(`cast send ${getAddress(RESOLVER)}`);
    expect(cmd).toContain(plan.setter);
    expect(cmd).toContain(AGENT);
    expect(cmd).toContain('--rpc-url "$RPC_URL" --browser');
    expect(cmd).not.toContain("http");
    expect(cmd).not.toContain("private-key");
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

const USER = "0x1CBA7da7EF26fA520D78f769241A884D9a90666a" as Address;
const OTHER_USER = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8" as Address;
const OTHER_AGENT = "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC" as Address;

describe("verifyReportedTradeOnChain", () => {
  const userTopic = padHex(USER as Hex, { size: 32 });
  const otherUserTopic = padHex(OTHER_USER as Hex, { size: 32 });

  it("returns matches when the receipt succeeded, was sent by the agent, and emitted TradeVault.SwapExecuted for the user", async () => {
    const client = {
      getTransactionReceipt: vi.fn().mockResolvedValue({
        status: "success" as const,
        from: AGENT.toLowerCase() as Address,
        logs: [{ address: VAULT.toLowerCase() as Address, topics: [SWAP_EXECUTED_TOPIC as Hex, userTopic] }],
      }),
    };
    expect(await verifyReportedTradeOnChain(client, TRADE_TX, VAULT, { agentAddress: AGENT })).toBe("matches");
    expect(await verifyReportedTradeOnChain(client, TRADE_TX, VAULT, { agentAddress: AGENT, userAddress: USER })).toBe(
      "matches",
    );
  });

  it("returns not_found for a foreign TradeVault swap sent by a different agent or for a different user", async () => {
    const foreignAgent = {
      getTransactionReceipt: vi.fn().mockResolvedValue({
        status: "success" as const,
        from: OTHER_AGENT,
        logs: [{ address: VAULT, topics: [SWAP_EXECUTED_TOPIC as Hex, userTopic] }],
      }),
    };
    expect(
      await verifyReportedTradeOnChain(foreignAgent, TRADE_TX, VAULT, { agentAddress: AGENT, userAddress: USER }),
    ).toBe("not_found");

    const foreignUser = {
      getTransactionReceipt: vi.fn().mockResolvedValue({
        status: "success" as const,
        from: AGENT,
        logs: [{ address: VAULT, topics: [SWAP_EXECUTED_TOPIC as Hex, otherUserTopic] }],
      }),
    };
    expect(
      await verifyReportedTradeOnChain(foreignUser, TRADE_TX, VAULT, { agentAddress: AGENT, userAddress: USER }),
    ).toBe("not_found");
  });

  it("returns not_found when receipt reverted, came from another contract, or fails to load", async () => {
    const reverted = {
      getTransactionReceipt: vi.fn().mockResolvedValue({
        status: "reverted" as const,
        from: AGENT,
        logs: [{ address: VAULT, topics: [SWAP_EXECUTED_TOPIC as Hex, userTopic] }],
      }),
    };
    expect(await verifyReportedTradeOnChain(reverted, TRADE_TX, VAULT, { agentAddress: AGENT })).toBe("not_found");

    const wrongContract = {
      getTransactionReceipt: vi.fn().mockResolvedValue({
        status: "success" as const,
        from: AGENT,
        logs: [{ address: AGENT, topics: [SWAP_EXECUTED_TOPIC as Hex, userTopic] }],
      }),
    };
    expect(await verifyReportedTradeOnChain(wrongContract, TRADE_TX, VAULT, { agentAddress: AGENT })).toBe("not_found");

    const missing = {
      getTransactionReceipt: vi.fn().mockRejectedValue(new Error("tx not found")),
    };
    expect(await verifyReportedTradeOnChain(missing, TRADE_TX, VAULT, { agentAddress: AGENT })).toBe("not_found");
  });
});

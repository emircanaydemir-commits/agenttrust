import type { BrowserAgentScope } from "./browser-agent-store";
import type { RunnerDeps } from "./runner-core";
import {
  type Address,
  type Hex,
  type PublicClient,
  createWalletClient,
  custom,
  encodeFunctionData,
  parseAbi,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { foundry, sepolia } from "viem/chains";
import { nowUnixSeconds } from "~~/lib/time";
import type { AnalysisResult, BuyParams, RiskProfile } from "~~/lib/types";

export const browserAgentAbi = parseAbi([
  "function policies(address user) view returns (address agent, uint256 maxAmountPerTrade, uint256 dailyLimit, uint256 maxUsdcPerEthX6, uint16 maxSlippageBps, uint64 validUntil)",
  "function spentToday(address user) view returns (uint256)",
  "function spentDay(address user) view returns (uint256)",
  "function executeBuyFor(address user, (bytes32 requestId, uint256 amountIn, uint256 maxUsdcPerEthX6, uint256 quoteOut, uint16 maxSlippageBps, uint256 deadline) p) returns (uint256)",
]);

export const BROWSER_AGENT_FUND_WEI = 2_000_000_000_000_000n;
export const BROWSER_AGENT_MIN_GAS_WEI = 200_000_000_000_000n;
export const BROWSER_AGENT_INTERVAL_MS = 60_000;

export function browserAgentChain(chainId: number | undefined) {
  if (chainId === sepolia.id) return sepolia;
  if (chainId === foundry.id && process.env.NODE_ENV === "development") return foundry;
  return undefined;
}

export type BrowserAgentStatus =
  "no agent" | "needs gas" | "needs policy for this agent" | "ready" | "running" | "policy expired";

export function browserAgentStatus(input: {
  agent?: Address;
  balance?: bigint;
  policy?: { agent: Address; validUntil: number };
  now: number;
  running: boolean;
}): BrowserAgentStatus {
  const { agent, balance, policy, now, running } = input;
  if (!agent) return "no agent";
  if (policy?.agent.toLowerCase() !== agent.toLowerCase()) {
    return balance !== undefined && balance < BROWSER_AGENT_MIN_GAS_WEI ? "needs gas" : "needs policy for this agent";
  }
  if (now > policy.validUntil) return "policy expired";
  if (balance === undefined || balance < BROWSER_AGENT_MIN_GAS_WEI) return "needs gas";
  return running ? "running" : "ready";
}

type BrowserChain = typeof sepolia | typeof foundry;
type BrowserNetwork = { publicClient: PublicClient; chain: BrowserChain; privateKey: Hex };

function signer({ privateKey, publicClient, chain }: BrowserNetwork) {
  return createWalletClient({
    account: privateKeyToAccount(privateKey),
    chain,
    transport: custom({ request: publicClient.request }, { retryCount: 0 }),
  });
}

export function browserRunnerConfig(
  scope: BrowserAgentScope,
  agent: Hex,
  amountInUsdc6: bigint,
  riskProfile: RiskProfile,
) {
  return { ...scope, agent, amountInUsdc6, riskProfile, cooldownS: 600, maxTradesPerRun: 3 };
}

export function createBrowserRunner({
  publicClient,
  chain,
  privateKey,
  vault,
  scope,
  active,
  appendLog,
  signal,
  fetchAnalysis = fetch,
}: BrowserNetwork & {
  vault: Address;
  scope: BrowserAgentScope;
  active: () => boolean;
  appendLog: RunnerDeps["appendLog"];
  signal?: AbortSignal;
  fetchAnalysis?: typeof fetch;
}): RunnerDeps {
  const wallet = signer({ publicClient, chain, privateKey });
  function check(user: Address) {
    if (!active() || user.toLowerCase() !== scope.user.toLowerCase() || scope.chainId !== chain.id) {
      throw new Error("Browser agent stopped");
    }
  }

  function trade(user: Address, params: BuyParams) {
    return {
      address: vault,
      abi: browserAgentAbi,
      functionName: "executeBuyFor" as const,
      account: wallet.account,
      args: [
        user,
        {
          requestId: params.requestId,
          amountIn: BigInt(params.amountIn),
          maxUsdcPerEthX6: BigInt(params.maxUsdcPerEthX6),
          quoteOut: BigInt(params.quoteOut),
          maxSlippageBps: params.maxSlippageBps,
          deadline: BigInt(params.deadline),
        },
      ] as const,
    };
  }

  return {
    now: nowUnixSeconds,
    async readPolicy(user) {
      check(user);
      const args = [user] as const;
      const base = { address: vault, abi: browserAgentAbi, args };
      const [policy, spentToday, spentDay] = await Promise.all([
        publicClient.readContract({ ...base, functionName: "policies" }),
        publicClient.readContract({ ...base, functionName: "spentToday" }),
        publicClient.readContract({ ...base, functionName: "spentDay" }),
      ]);
      return {
        agent: policy[0] as Hex,
        maxAmountPerTrade: policy[1],
        dailyLimit: policy[2],
        maxUsdcPerEthX6: policy[3],
        maxSlippageBps: policy[4],
        validUntil: Number(policy[5]),
        spentToday,
        spentDay,
      };
    },
    async analyze(request) {
      check(request.userAddress);
      const { amountInUsdc6, maxUsdcPerEthX6, riskProfile, maxSlippageBps } = request.conditions;
      const response = await fetchAnalysis("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal,
        body: JSON.stringify({
          userAddress: scope.user,
          chainId: scope.chainId,
          mode: "autonomous",
          conditions: { amountInUsdc6, maxUsdcPerEthX6, riskProfile, maxSlippageBps },
        }),
      });
      if (!response.ok) throw new Error("Analysis unavailable");
      const result = (await response.json()) as AnalysisResult;
      if (result.mode !== "autonomous" || (result.quote && result.quote.chainId !== scope.chainId)) {
        throw new Error("Analysis network mismatch");
      }
      return result;
    },
    async simulate(user, params) {
      check(user);
      try {
        await publicClient.simulateContract(trade(user, params));
        return { ok: true };
      } catch {
        return { ok: false, errorName: null };
      }
    },
    async send(user, params) {
      check(user);
      await publicClient.simulateContract(trade(user, params));
      check(user);
      const data = encodeTrade(user, params);
      const [gas, gasPrice, nonce] = await Promise.all([
        publicClient.estimateGas({ account: wallet.account.address, to: vault, data }),
        publicClient.getGasPrice(),
        publicClient.getTransactionCount({ address: wallet.account.address, blockTag: "pending" }),
      ]);
      check(user);
      const serializedTransaction = await wallet.account.signTransaction({
        type: "legacy",
        to: vault,
        data,
        gas,
        gasPrice,
        nonce,
        chainId: chain.id,
      });
      check(user);
      return wallet.sendRawTransaction({ serializedTransaction });
    },
    async waitForReceipt(hash) {
      const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 });
      return receipt.status;
    },
    async appendLog(entry) {
      // Keep only validated display fields. Neither server prose nor raw RPC errors belong in local logs.
      const vote = (value: unknown) => (value === "YES" || value === "NO" ? value : "ABSTAIN");
      await appendLog({
        ...entry,
        user: scope.user,
        analysisId: null,
        requestId: null,
        amountInUsdc6: null,
        reasonCodes: entry.reasonCodes.filter(code => typeof code === "string" && /^[A-Z_]{1,40}$/.test(code)),
        votes: entry.votes
          ? {
              market: vote(entry.votes.market),
              risk: vote(entry.votes.risk),
              cost: vote(entry.votes.cost),
            }
          : null,
        decision: entry.decision === "PROPOSED" || entry.decision === "NO_TRADE" ? entry.decision : null,
        txHash: entry.txHash && /^0x[0-9a-fA-F]{64}$/.test(entry.txHash) ? entry.txHash : null,
        message: roundMessage[entry.status],
      });
    },
  };
}

const roundMessage = {
  NO_TRADE: "No trade was sent this round.",
  SIMULATION_FAILED: "Trade simulation was rejected. No trade was sent.",
  SUBMITTED: "The agent submitted the trade.",
  CONFIRMED: "TradeVault confirmed the trade.",
  REVERTED: "The trade reverted onchain.",
  ERROR: "The round could not finish. Check the transaction if a link is shown.",
};

function encodeTrade(user: Address, p: BuyParams) {
  return encodeFunctionData({
    abi: browserAgentAbi,
    functionName: "executeBuyFor",
    args: [
      user,
      {
        requestId: p.requestId,
        amountIn: BigInt(p.amountIn),
        maxUsdcPerEthX6: BigInt(p.maxUsdcPerEthX6),
        quoteOut: BigInt(p.quoteOut),
        maxSlippageBps: p.maxSlippageBps,
        deadline: BigInt(p.deadline),
      },
    ],
  });
}

export async function withdrawBrowserGas(network: BrowserNetwork, user: Address, active: () => boolean) {
  const { publicClient } = network;
  const wallet = signer(network);
  const account = wallet.account.address;
  const balance = await publicClient.getBalance({ address: account });
  if (balance === 0n) return;
  const gas = 21_000n;
  const gasPrice = await publicClient.getGasPrice();
  const fee = gas * gasPrice;
  if (balance <= fee) throw new Error("Not enough ETH to withdraw");
  const value = balance - fee;
  if ((await publicClient.estimateGas({ account, to: user, value })) > gas) {
    throw new Error("The destination requires more gas than a standard wallet");
  }
  const nonce = await publicClient.getTransactionCount({ address: account, blockTag: "pending" });
  if (!active()) throw new Error("Wallet changed");
  const serializedTransaction = await wallet.account.signTransaction({
    to: user,
    value,
    gas,
    gasPrice,
    nonce,
    chainId: network.chain.id,
    type: "legacy",
  });
  if (!active()) throw new Error("Wallet changed");
  const hash = await wallet.sendRawTransaction({ serializedTransaction });
  const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 });
  if (receipt.status !== "success" || (await publicClient.getBalance({ address: account })) !== 0n) {
    throw new Error("Withdrawal could not be confirmed in full");
  }
}

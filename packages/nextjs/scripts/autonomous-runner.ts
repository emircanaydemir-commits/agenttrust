/**
 * Autonomous runner entry point (ARCHITECTURE.md 10.3). Runs LOCALLY only (not on Vercel).
 *
 *   yarn runner          # poll every POLL_INTERVAL_S until MAX_TRADES_PER_RUN trades or Ctrl+C
 *   yarn runner --once   # one round, then exit
 *
 * Env (packages/nextjs/.env.local, never committed):
 *   AGENT_PRIVATE_KEY   agent TEST wallet key; this wallet only holds test ETH for gas
 *   RUNNER_USER         address whose on-chain policy the agent trades under
 *   RUNNER_RISK_PROFILE low | medium | high (default medium; say it in the video if you change it for the demo)
 *   RUNNER_AMOUNT_USDC6 max USDC per trade from the runner side (default 5000000 = 5 USDC; the policy may lower it)
 *   MAX_TRADES_PER_RUN  default 3 (demo safety)
 *   POLL_INTERVAL_S, COOLDOWN_S, plus the usual RPC/Uniswap variables from lib/env.ts.
 *
 * The key is read from env only, never printed or logged. Output lines contain no URLs or keys.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { type Chain, createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { foundry, sepolia } from "viem/chains";
import { z } from "zod";
import deployedContracts from "~~/contracts/deployedContracts";
import { analyze, parseAnalyzeRequest } from "~~/lib/analysis/analyze";
import { appendLogEntry } from "~~/lib/autonomous/log-store";
import {
  type OnchainPolicyState,
  type RunnerConfig,
  type RunnerDeps,
  type RunnerState,
  initialRunnerState,
  runRound,
} from "~~/lib/autonomous/runner-core";
import { assertRunnerAgentEns } from "~~/lib/autonomous/runner-ens";
import { extractContractErrorName } from "~~/lib/contract-errors";
import { PERMISSIONED_RESOLVER_ABI, publishAgentStatus } from "~~/lib/ens/status-publisher";
import { getServerEnv } from "~~/lib/env";
import { getMarketDataProvider } from "~~/lib/market-data";
import { nowUnixSeconds } from "~~/lib/time";
import type { BuyParams } from "~~/lib/types";
import { getQuoteProvider, getTwapProvider } from "~~/lib/uniswap";

const LOCAL_CHAIN_ID = 31337;

// Same env files as `next dev` in this package; values already in process.env win.
for (const file of [".env.local", ".env"]) {
  const full = path.join(process.cwd(), file);
  if (existsSync(full)) process.loadEnvFile(full);
}

const runnerEnvSchema = z.object({
  RUNNER_USER: z.string().regex(/^0x[0-9a-fA-F]{40}$/, "must be a 0x-prefixed address"),
  RUNNER_RISK_PROFILE: z.enum(["low", "medium", "high"]).default("medium"),
  RUNNER_AMOUNT_USDC6: z
    .string()
    .regex(/^[1-9]\d*$/, "must be a positive integer (USDC, 6 decimals)")
    .default("5000000"),
  MAX_TRADES_PER_RUN: z.coerce.number().int().positive().default(3),
});

function fail(message: string): never {
  console.error(`[runner] ${message}`);
  process.exit(1);
}

function short(value: string) {
  return `${value.slice(0, 6)}…${value.slice(-4)}`;
}

async function main() {
  const once = process.argv.includes("--once");
  const env = getServerEnv();
  const runnerEnvResult = runnerEnvSchema.safeParse(process.env);
  if (!runnerEnvResult.success) {
    fail(
      `invalid runner env: ${runnerEnvResult.error.issues.map(i => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
    );
  }
  const runnerEnv = runnerEnvResult.data;
  if (!env.AGENT_PRIVATE_KEY) fail("AGENT_PRIVATE_KEY is not set (agent TEST wallet only).");

  const chainId = env.USE_MOCKS ? LOCAL_CHAIN_ID : env.NEXT_PUBLIC_CHAIN_ID!;
  const chain: Chain | undefined = { [sepolia.id]: sepolia, [foundry.id]: foundry }[chainId];
  if (!chain) fail(`unsupported chain ${chainId}`);

  const contracts = deployedContracts as Record<
    number,
    { TradeVault?: { address: `0x${string}`; abi: readonly unknown[] } }
  >;
  const vault = contracts[chainId]?.TradeVault;
  if (!vault) fail(`no TradeVault in deployedContracts.ts for chain ${chainId}`);

  const account = privateKeyToAccount(env.AGENT_PRIVATE_KEY as `0x${string}`);
  const transport = http(env.USE_MOCKS ? "http://127.0.0.1:8545" : env.RPC_URL, { timeout: 15_000, retryCount: 1 });
  const publicClient = createPublicClient({ chain, transport });
  const walletClient = createWalletClient({ chain, transport, account });

  if (env.RUNNER_AGENT_ENS) {
    const ensClient =
      chainId === sepolia.id
        ? publicClient
        : createPublicClient({ chain: sepolia, transport: http(env.RPC_URL, { timeout: 15_000, retryCount: 1 }) });
    try {
      const ensCheck = await assertRunnerAgentEns(ensClient, env.RUNNER_AGENT_ENS, account.address);
      if (ensCheck.checked) {
        console.log(`[runner] ENS verified: ${ensCheck.name} -> ${short(ensCheck.address)}`);
      }
    } catch (error) {
      fail(error instanceof Error ? error.message : "ENS name does not match the agent wallet");
    }
  }
  const abi = vault.abi as typeof deployedContracts extends Record<number, { TradeVault: { abi: infer A } }>
    ? A
    : never;

  const config: RunnerConfig = {
    user: runnerEnv.RUNNER_USER as `0x${string}`,
    agent: account.address as `0x${string}`,
    chainId,
    riskProfile: runnerEnv.RUNNER_RISK_PROFILE,
    amountInUsdc6: BigInt(runnerEnv.RUNNER_AMOUNT_USDC6),
    cooldownS: env.COOLDOWN_S ?? 600,
    maxTradesPerRun: runnerEnv.MAX_TRADES_PER_RUN,
  };

  const toTuple = (p: BuyParams) =>
    ({
      requestId: p.requestId,
      amountIn: BigInt(p.amountIn),
      maxUsdcPerEthX6: BigInt(p.maxUsdcPerEthX6),
      quoteOut: BigInt(p.quoteOut),
      maxSlippageBps: p.maxSlippageBps,
      deadline: BigInt(p.deadline),
    }) as const;

  const simulateBuy = (user: `0x${string}`, p: BuyParams) =>
    publicClient.simulateContract({
      address: vault.address,
      abi,
      functionName: "executeBuyFor",
      args: [user, toTuple(p)],
      account,
    } as never);

  const deps: RunnerDeps = {
    now: nowUnixSeconds,
    async readPolicy(user): Promise<OnchainPolicyState> {
      const read = (functionName: string) =>
        publicClient.readContract({
          address: vault.address,
          abi,
          functionName,
          args: [user],
        } as never) as Promise<unknown>;
      const [policy, spentToday, spentDay] = await Promise.all([
        read("policies") as Promise<readonly [`0x${string}`, bigint, bigint, bigint, number, bigint]>,
        read("spentToday") as Promise<bigint>,
        read("spentDay") as Promise<bigint>,
      ]);
      return {
        agent: policy[0],
        maxAmountPerTrade: policy[1],
        dailyLimit: policy[2],
        maxUsdcPerEthX6: policy[3],
        maxSlippageBps: Number(policy[4]),
        validUntil: Number(policy[5]),
        spentToday,
        spentDay,
      };
    },
    analyze: request =>
      analyze(parseAnalyzeRequest(request, chainId), {
        marketData: getMarketDataProvider(),
        quotes: getQuoteProvider(),
        twap: getTwapProvider() ?? undefined,
        chainId,
      }),
    async simulate(user, p) {
      try {
        await simulateBuy(user, p);
        return { ok: true };
      } catch (error) {
        return { ok: false, errorName: extractContractErrorName(error) ?? null };
      }
    },
    async send(user, p) {
      const { request } = (await simulateBuy(user, p)) as { request: Parameters<typeof walletClient.writeContract>[0] };
      return walletClient.writeContract(request);
    },
    async waitForReceipt(hash) {
      const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 120_000 });
      return receipt.status;
    },
    appendLog: appendLogEntry,
    onWarning: message => console.warn(`[runner] warning: ${message}`),
    ...(env.RUNNER_AGENT_ENS && chainId === sepolia.id
      ? {
          publishStatus: async status => {
            const res = await publishAgentStatus({
              ensName: env.RUNNER_AGENT_ENS,
              agentAddress: account.address,
              payload: status,
              client: {
                getEnsResolver: ({ name }) => publicClient.getEnsResolver({ name }),
                hasSetTextRole: async ({ resolver, resource, roleBitmap, account: acc }) =>
                  publicClient.readContract({
                    address: resolver,
                    abi: PERMISSIONED_RESOLVER_ABI,
                    functionName: "hasRoles",
                    args: [resource, roleBitmap, acc],
                  }),
                setText: async ({ resolver, dnsName, key, value }) =>
                  walletClient.writeContract({
                    address: resolver,
                    abi: PERMISSIONED_RESOLVER_ABI,
                    functionName: "setText",
                    args: [dnsName, key, value],
                    account,
                    chain,
                  }),
              },
            });
            if (res.status === "published") {
              console.log(`[runner] ENS status published to ${env.RUNNER_AGENT_ENS} (${short(res.txHash)})`);
            }
            return res;
          },
        }
      : {}),
  };

  console.log(
    `[runner] chain ${chainId} · vault ${short(vault.address)} · agent ${short(account.address)} · user ${short(config.user)} · ` +
      `risk ${config.riskProfile} · max ${config.amountInUsdc6} USDC6/trade · poll ${env.POLL_INTERVAL_S}s · cooldown ${config.cooldownS}s · ` +
      `max ${config.maxTradesPerRun} trades${once ? " · once" : ""}`,
  );

  let state: RunnerState = initialRunnerState;
  let stopping = false;
  process.on("SIGINT", () => {
    stopping = true;
    console.log("[runner] stopping after this round…");
  });

  while (!stopping) {
    const result = await runRound(config, deps, state);
    state = result.state;
    console.log(
      `[runner] ${new Date().toISOString()} ${result.outcome} (trades ${state.tradesThisRun}/${config.maxTradesPerRun})`,
    );
    if (result.stop || once) break;
    await new Promise(resolve => setTimeout(resolve, (env.POLL_INTERVAL_S ?? 60) * 1000));
  }
}

main().catch(error => fail(`stopped: ${error instanceof Error ? error.name : "UnknownError"}`));

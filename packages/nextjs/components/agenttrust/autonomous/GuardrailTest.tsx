"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import { type Address, zeroAddress } from "viem";
import { useAccount, useChainId, usePublicClient } from "wagmi";
import { CheckCircleIcon, ShieldExclamationIcon } from "@heroicons/react/24/outline";
import { useDeployedContractInfo, useScaffoldReadContract } from "~~/hooks/scaffold-eth";
import {
  type GuardrailRow as Row,
  guardrailContextKey,
  guardrailRunReducer,
  initialRunState,
} from "~~/lib/guardrails/run-state";
import {
  type GuardrailPolicy,
  type ScenarioResult,
  allowedTradeAmount,
  buildScenarios,
  classifyResult,
  isPolicyActive,
  outcomeFromError,
  summarize,
} from "~~/lib/guardrails/scenarios";
import { nowUnixSeconds } from "~~/lib/time";
import { getUniswapConfig } from "~~/lib/uniswap/config";
import { type QuoteClient, createUniswapQuoteProvider } from "~~/lib/uniswap/quote";
import type { AllowedChainIds } from "~~/utils/scaffold-eth";

type PolicyTuple = readonly [Address, bigint, bigint, bigint, number, bigint];

function toPolicy(t: PolicyTuple): GuardrailPolicy {
  return {
    agent: t[0],
    maxAmountPerTrade: t[1],
    dailyLimit: t[2],
    maxUsdcPerEthX6: t[3],
    maxSlippageBps: Number(t[4]),
    validUntil: t[5],
  };
}

/**
 * T44 "Test my guardrails": simulates rule-breaking trades (and one allowed trade) against
 * TradeVault.executeBuyFor with eth_call and shows the contract's real answer.
 * Nothing is sent, nothing is signed, nothing is spent.
 */
export function GuardrailTest() {
  const { address } = useAccount();
  const chainId = useChainId() as AllowedChainIds;
  const client = usePublicClient({ chainId });
  const { data: vault } = useDeployedContractInfo({ contractName: "TradeVault", chainId });
  const { data: policyTuple } = useScaffoldReadContract({
    contractName: "TradeVault",
    functionName: "policies",
    args: [address],
    chainId,
  });

  const [now, setNow] = useState(nowUnixSeconds());
  useEffect(() => {
    const timer = setInterval(() => setNow(nowUnixSeconds()), 5_000);
    return () => clearInterval(timer);
  }, []);

  const policy = policyTuple ? toPolicy(policyTuple as PolicyTuple) : undefined;
  const active = Boolean(policy && isPolicyActive(policy, now));
  const ready = Boolean(address && vault && client);

  // Results belong to the wallet, chain and policy that started the run (T44b).
  const contextKey = guardrailContextKey({ account: address, chainId, policy, active });
  const [run, dispatch] = useReducer(guardrailRunReducer, contextKey, initialRunState);
  if (run.key !== contextKey) {
    // Context changed: clear during render so old rows are never painted under the new wallet.
    dispatch({ type: "context", key: contextKey });
  }
  const { rows, running, failed } = run;
  const lastRunId = useRef(0);

  async function runTest() {
    if (running || !address || !vault || !client) return;
    const runId = ++lastRunId.current;
    const key = contextKey;
    const setRows = (next: Row[]) => dispatch({ type: "rows", runId, key, rows: next });
    dispatch({ type: "start", runId, key });
    try {
      const [fresh, spentToday, spentDay, block] = await Promise.all([
        client.readContract({ address: vault.address, abi: vault.abi, functionName: "policies", args: [address] }),
        client.readContract({ address: vault.address, abi: vault.abi, functionName: "spentToday", args: [address] }),
        client.readContract({ address: vault.address, abi: vault.abi, functionName: "spentDay", args: [address] }),
        client.getBlock(),
      ]);
      const current = toPolicy(fresh as PolicyTuple);
      const now = Number(block.timestamp);
      if (current.agent === zeroAddress || !isPolicyActive(current, now)) {
        setRows([]);
        return;
      }

      // Live QuoterV2 quote for the allowed trade. No quote -> that scenario is skipped, never faked.
      let quoteOut: bigint | undefined;
      const amount = allowedTradeAmount(current, spentToday as bigint, spentDay as bigint, now);
      const route = getUniswapConfig(chainId);
      if (amount > 0n && route) {
        try {
          const quotes = createUniswapQuoteProvider({
            client: client as unknown as QuoteClient,
            route: {
              chainId: route.chainId,
              usdc: route.usdc as `0x${string}`,
              weth: route.weth as `0x${string}`,
              poolFee: route.poolFee,
              quoterV2: route.quoterV2 as `0x${string}`,
            },
          });
          quoteOut = BigInt((await quotes.getQuote(amount)).quoteOutWethWei);
        } catch {
          quoteOut = undefined;
        }
      }

      const scenarios = buildScenarios({
        user: address,
        policy: current,
        spentToday: spentToday as bigint,
        spentDay: spentDay as bigint,
        quoteOut,
        now,
      });
      const next: Row[] = scenarios.map(scenario => ({ scenario, state: scenario.skip ? "skipped" : "pending" }));
      setRows([...next]);

      for (let i = 0; i < next.length; i++) {
        const { scenario } = next[i];
        if (scenario.skip) continue;
        next[i] = { scenario, state: "running" };
        setRows([...next]);
        let outcome;
        try {
          await client.simulateContract({
            account: scenario.sender,
            address: vault.address,
            abi: vault.abi,
            functionName: "executeBuyFor",
            args: [address, scenario.params],
          });
          outcome = { ok: true } as const;
        } catch (error) {
          outcome = outcomeFromError(error);
        }
        next[i] = { scenario, state: "done", result: classifyResult(scenario, outcome) };
        setRows([...next]);
      }
    } catch {
      // Never show the raw error: it can contain the RPC URL.
      dispatch({ type: "fail", runId, key });
    } finally {
      dispatch({ type: "finish", runId, key });
    }
  }

  const finished = rows && rows.length > 0 && !running;

  return (
    <section aria-label="Test my guardrails" className="rounded border border-base-300 bg-base-100 p-4">
      <h2 className="m-0 font-semibold">Test my guardrails</h2>
      <p className="mt-1 text-sm">
        We simulate these trades against TradeVault on Sepolia. Nothing is sent and nothing is spent.
      </p>

      {!address ? (
        <p className="text-sm">Connect your wallet to test your guardrails.</p>
      ) : !active || (rows && rows.length === 0) ? (
        <p className="text-sm">Set an agent policy first to test it.</p>
      ) : null}

      <button
        type="button"
        className="btn btn-primary btn-sm"
        disabled={!ready || !active || running}
        onClick={runTest}
      >
        {running && <span className="loading loading-spinner loading-xs" />}
        {running ? "Testing..." : "Test my guardrails"}
      </button>

      {failed && (
        <p role="alert" className="alert alert-error mt-3">
          Could not run the test on Sepolia. Try again.
        </p>
      )}

      {rows && rows.length > 0 && (
        <ul className="m-0 mt-4 flex list-none flex-col gap-3 p-0">
          {rows.map(({ scenario, state, result }) => (
            <li key={scenario.id} className="rounded border border-base-300 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{scenario.title}</span>
                <ResultBadge state={state} result={result} />
              </div>
              {state === "skipped" && <p className="mb-0 mt-1 text-sm text-base-content/70">{scenario.skip}</p>}
              {result && (
                <p className="mb-0 mt-1 break-words text-sm">
                  {result.errorName && <code className="mr-2">{result.errorName}</code>}
                  {result.reason}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {finished && (
        <p role="status" className="mb-0 mt-4 font-semibold">
          {summarize(
            rows.map(r => ({
              expect: r.scenario.expect,
              status: r.state === "done" && r.result ? r.result.status : "skipped",
            })),
          )}
        </p>
      )}
    </section>
  );
}

function ResultBadge({ state, result }: { state: Row["state"]; result?: ScenarioResult }) {
  if (state === "pending") return <span className="badge badge-ghost">Waiting</span>;
  if (state === "running") return <span className="loading loading-spinner loading-sm" aria-label="Simulating" />;
  if (state === "skipped") return <span className="badge badge-ghost">Skipped</span>;
  if (result?.status === "blocked") {
    return (
      <span className="badge badge-error gap-1">
        <ShieldExclamationIcon className="h-4 w-4" aria-hidden="true" />
        Blocked by TradeVault
      </span>
    );
  }
  if (result?.status === "allowed") {
    return (
      <span className="badge badge-success gap-1">
        <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
        Allowed
      </span>
    );
  }
  return <span className="badge badge-warning">Unexpected</span>;
}

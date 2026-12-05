"use client";

import { useEffect, useId, useReducer, useRef, useState } from "react";
import { type Address, zeroAddress } from "viem";
import { sepolia } from "viem/chains";
import { useAccount, useChainId, usePublicClient } from "wagmi";
import { CheckCircleIcon, ShieldCheckIcon, ShieldExclamationIcon } from "@heroicons/react/24/outline";
import {
  useConfiguredAgentEns,
  useVerifiedAgentIdentity,
} from "~~/components/agenttrust/autonomous/useAgentEnsIdentity";
import { useDeployedContractInfo, useScaffoldReadContract } from "~~/hooks/scaffold-eth";
import { scenarioDetails } from "~~/lib/guardrails/details";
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
  remainingToday,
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
      const snapshot = {
        policy: current,
        remaining: remainingToday(current, spentToday as bigint, spentDay as bigint, now),
      };
      const next: Row[] = scenarios.map(scenario => ({
        scenario,
        snapshot,
        state: scenario.skip ? "skipped" : "pending",
      }));
      setRows([...next]);

      for (let i = 0; i < next.length; i++) {
        const { scenario } = next[i];
        if (scenario.skip) continue;
        next[i] = { scenario, snapshot, state: "running" };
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
        next[i] = {
          scenario,
          snapshot,
          state: "done",
          result: classifyResult(scenario, outcome),
          accepted: outcome.ok,
        };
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
    <section aria-label="Test my guardrails" className="card border border-base-300 bg-base-100 shadow-sm">
      <div className="card-body gap-3 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ShieldCheckIcon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="m-0 text-base font-semibold">Test my guardrails</h2>
            <p className="m-0 mt-0.5 text-xs text-base-content/70">
              We simulate these trades against TradeVault on Sepolia. Nothing is sent and nothing is spent.
            </p>
          </div>
        </div>

        {!address ? (
          <p className="m-0 text-sm text-base-content/70">Connect your wallet to test your guardrails.</p>
        ) : !active || (rows && rows.length === 0) ? (
          <p className="m-0 text-sm text-base-content/70">Set an agent policy first to test it.</p>
        ) : null}

        <div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!ready || !active || running}
            onClick={runTest}
          >
            {running && <span className="loading loading-spinner loading-xs" />}
            {running ? "Testing..." : "Test my guardrails"}
          </button>
        </div>

        {failed && (
          <p role="alert" className="alert alert-error m-0 py-2 text-sm">
            Could not run the test on Sepolia. Try again.
          </p>
        )}

        {rows && rows.length > 0 && (
          <GuardrailResults
            key={run.runId}
            rows={rows}
            finished={Boolean(finished)}
            explorerUrl={
              chainId === sepolia.id && vault ? `${sepolia.blockExplorers.default.url}/address/${vault.address}` : null
            }
          />
        )}
        {finished && (
          <p role="status" className="m-0 text-sm font-semibold">
            {summarize(
              rows.map(r => ({
                expect: r.scenario.expect,
                status: r.state === "done" && r.result ? r.result.status : "skipped",
              })),
            )}
          </p>
        )}
      </div>
    </section>
  );
}

function GuardrailResults({
  rows,
  finished,
  explorerUrl,
}: {
  rows: Row[];
  finished: boolean;
  explorerUrl: string | null;
}) {
  const prefix = useId();
  const [expanded, setExpanded] = useState<string[]>([]);
  const eligible = rows.filter(row => row.snapshot && (row.state === "done" || row.state === "skipped"));
  const allExpanded = eligible.length > 0 && eligible.every(row => expanded.includes(row.scenario.id));
  const configuredName = useConfiguredAgentEns();
  const { identity } = useVerifiedAgentIdentity(rows[0]?.snapshot?.policy.agent, configuredName);
  const agentName = identity?.status === "verified" ? identity.name : null;

  return (
    <>
      {finished && eligible.length > 0 && (
        <button
          type="button"
          className="btn btn-ghost btn-sm self-start"
          onClick={() => setExpanded(allExpanded ? [] : eligible.map(row => row.scenario.id))}
        >
          {allExpanded ? "Hide all details" : "Show all details"}
        </button>
      )}
      <ul className="m-0 flex min-w-0 list-none flex-col gap-2.5 p-0">
        {rows.map(({ scenario, state, result, snapshot, accepted }) => {
          const details =
            snapshot && (state === "done" || state === "skipped")
              ? scenarioDetails(scenario, snapshot.policy, snapshot.remaining, result, accepted)
              : null;
          const id = `${prefix}-${scenario.id}`;
          const open = expanded.includes(scenario.id);

          return (
            <li key={scenario.id} className="min-w-0 rounded-lg border border-base-300 bg-base-200/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium">{scenario.title}</span>
                <ResultBadge state={state} result={result} />
              </div>
              {scenario.skip && <p className="mb-0 mt-1 text-xs text-base-content/70">{scenario.skip}</p>}
              {result && (
                <p className="mb-0 mt-1 wrap-anywhere text-xs text-base-content/80">
                  {result.errorName && (
                    <code className="mr-1.5 rounded bg-error/10 px-1.5 py-0.5 font-mono text-error">
                      {result.errorName}
                    </code>
                  )}
                  {result.reason}
                </p>
              )}
              {details && (
                <>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs mt-2"
                    aria-expanded={open}
                    aria-controls={id}
                    onClick={() =>
                      setExpanded(current =>
                        current.includes(scenario.id)
                          ? current.filter(item => item !== scenario.id)
                          : [...current, scenario.id],
                      )
                    }
                  >
                    {open ? "Hide details" : "Show details"}
                  </button>
                  <div
                    id={id}
                    hidden={!open}
                    className="mt-2 space-y-2 wrap-anywhere rounded-lg bg-base-100 p-3 text-xs"
                  >
                    <dl className="m-0 grid gap-2">
                      <div>
                        <dt className="font-semibold">Rule checked</dt>
                        <dd>{details.rule}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold">
                          {scenario.skip ? "Planned attempt" : scenario.id === "stranger" ? "Sent from" : "Agent tried"}
                        </dt>
                        <dd>{details.tried}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold">
                          {scenario.id === "stranger"
                            ? "Your agent"
                            : scenario.id === "daily"
                              ? "Left today"
                              : "Your limit"}
                        </dt>
                        <dd>
                          {scenario.id === "stranger" && agentName ? `${agentName} (${details.limit})` : details.limit}
                        </dd>
                      </div>
                    </dl>
                    <div>
                      <p className="m-0 font-semibold">Other values</p>
                      <ul className="m-0 mt-1 list-none space-y-1 p-0">
                        {details.otherChecks.map(check => (
                          <li key={check.label}>
                            <span className="font-medium">{check.label}</span> {check.value} / {check.limit}{" "}
                            <span className={check.ok ? "text-success" : "text-error"}>
                              {check.ok ? "✓ Within limit" : "✕ Outside limit"}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="m-0 font-semibold">Contract answer</p>
                      <p className="m-0">
                        <code>{details.contractAnswer}</code>
                        {!scenario.skip && (
                          <>
                            {" "}
                            · <code>TradeVault.executeBuyFor</code>
                          </>
                        )}
                      </p>
                    </div>
                    <p className="m-0 text-base-content/75">
                      {scenario.skip
                        ? "This scenario was not simulated."
                        : explorerUrl
                          ? "Simulated with eth_call on Sepolia. Nothing was sent."
                          : "Simulated with eth_call. Nothing was sent."}{" "}
                      {explorerUrl && (
                        <a className="link" href={explorerUrl} target="_blank" rel="noopener noreferrer">
                          TradeVault on Sepolia Etherscan
                        </a>
                      )}
                    </p>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
function ResultBadge({ state, result }: { state: Row["state"]; result?: ScenarioResult }) {
  if (state === "pending") return <span className="badge badge-sm badge-ghost rounded-full">Waiting</span>;
  if (state === "running") return <span className="loading loading-spinner loading-sm" aria-label="Simulating" />;
  if (state === "skipped") return <span className="badge badge-sm badge-ghost rounded-full">Skipped</span>;
  if (result?.status === "blocked") {
    return (
      <span className="badge badge-sm badge-error gap-1 rounded-full">
        <ShieldExclamationIcon className="h-4 w-4" aria-hidden="true" />
        Blocked by TradeVault
      </span>
    );
  }
  if (result?.status === "allowed") {
    return (
      <span className="badge badge-sm badge-success gap-1 rounded-full">
        <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
        Allowed
      </span>
    );
  }
  return <span className="badge badge-sm badge-warning rounded-full">Unexpected</span>;
}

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
import { type ScenarioDetails, scenarioDetails } from "~~/lib/guardrails/details";
import {
  type GuardrailRow as Row,
  guardrailContextKey,
  guardrailRunReducer,
  initialRunState,
} from "~~/lib/guardrails/run-state";
import {
  type GuardrailPolicy,
  type ScenarioId,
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

  // T54: the agent's verified ENS name, shown in the stranger row's details.
  const configuredEns = useConfiguredAgentEns();
  const { identity } = useVerifiedAgentIdentity(active ? policy?.agent : undefined, configuredEns);
  const agentName = identity?.status === "verified" ? identity.name : null;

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
      // The values "Show details" displays: exactly what this run read and simulated.
      const snapshot = {
        policy: current,
        remainingToday: remainingToday(current, spentToday as bigint, spentDay as bigint, now),
        quoteOut,
      };
      const next: Row[] = scenarios.map(scenario => ({
        scenario,
        state: scenario.skip ? "skipped" : "pending",
        snapshot,
      }));
      setRows([...next]);

      for (let i = 0; i < next.length; i++) {
        const { scenario } = next[i];
        if (scenario.skip) continue;
        next[i] = { ...next[i], state: "running" };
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
        next[i] = { ...next[i], state: "done", result: classifyResult(scenario, outcome) };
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
          <GuardrailResults rows={rows} agentName={agentName} vault={vault?.address} chainId={chainId} />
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

/**
 * Scenario rows with T54 "Show details". Buttons appear only for rows the simulation answered;
 * "Show all details" opens every row at once (for screenshots and the video).
 */
export function GuardrailResults({
  rows,
  agentName,
  vault,
  chainId,
}: {
  rows: Row[];
  agentName: string | null;
  vault?: Address;
  chainId: number;
}) {
  const detailsId = useId();
  const [openDetails, setOpenDetails] = useState<ReadonlySet<ScenarioId>>(() => new Set());
  const detailRows = rows.filter(row => row.state === "done" && row.snapshot);
  const allOpen = detailRows.length > 0 && detailRows.every(row => openDetails.has(row.scenario.id));

  function toggleDetails(id: ScenarioId) {
    setOpenDetails(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <>
      {detailRows.length > 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => setOpenDetails(allOpen ? new Set() : new Set(detailRows.map(row => row.scenario.id)))}
          >
            {allOpen ? "Hide all details" : "Show all details"}
          </button>
        </div>
      )}
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {rows.map(({ scenario, state, result, snapshot }) => {
          const panelId = `${detailsId}-${scenario.id}`;
          const isOpen = openDetails.has(scenario.id);
          return (
            <li key={scenario.id} className="min-w-0 rounded-lg border border-base-300 bg-base-200/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium">{scenario.title}</span>
                <ResultBadge state={state} result={result} />
              </div>
              {state === "skipped" && <p className="mb-0 mt-1 text-xs text-base-content/70">{scenario.skip}</p>}
              {result && (
                <p className="mb-0 mt-1 break-words text-xs text-base-content/80">
                  {result.errorName && (
                    <code className="mr-1.5 rounded bg-error/10 px-1.5 py-0.5 font-mono text-error">
                      {result.errorName}
                    </code>
                  )}
                  {result.reason}
                </p>
              )}
              {state === "done" && snapshot && (
                <>
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs mt-1.5 px-1.5"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleDetails(scenario.id)}
                  >
                    {isOpen ? "Hide details" : "Show details"}
                  </button>
                  <div id={panelId} hidden={!isOpen}>
                    {isOpen && (
                      <DetailsPanel
                        details={scenarioDetails(scenario, snapshot.policy, result, {
                          remainingToday: snapshot.remainingToday,
                          quoteOut: snapshot.quoteOut,
                          agentName,
                        })}
                        vault={vault}
                        chainId={chainId}
                      />
                    )}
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

/** T54: the real values behind one scenario row. Display only. */
function DetailsPanel({ details, vault, chainId }: { details: ScenarioDetails; vault?: Address; chainId: number }) {
  const onSepolia = chainId === sepolia.id;
  const vaultUrl = onSepolia && vault ? `${sepolia.blockExplorers.default.url}/address/${vault}` : null;
  const accepted = details.contractAnswer === "Accepted";
  const insideAll = details.rule === "Inside every limit"; // the allowed trade tests no single rule
  return (
    <div className="mt-1.5 rounded-md border border-base-300 bg-base-100 p-2.5 text-xs">
      <dl className="m-0 grid grid-cols-1 gap-x-3 gap-y-1.5 sm:grid-cols-[8.5rem_minmax(0,1fr)]">
        <dt className="font-medium text-base-content/70">Rule checked</dt>
        <dd className="m-0 font-semibold">{details.rule}</dd>

        <dt className="font-medium text-base-content/70">{insideAll ? "Agent tried" : "Agent tried vs limit"}</dt>
        <dd className="m-0 break-words tabular-nums">
          {details.tried}
          {!insideAll && <span className="text-base-content/70"> · </span>}
          {!insideAll && details.limit}
        </dd>

        <dt className="font-medium text-base-content/70">Other values</dt>
        <dd className="m-0">
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {details.otherChecks.map(check => (
              <li key={check.rule} className="break-words">
                <span className="text-base-content/70">{check.label}: </span>
                {check.rule === "who" ? (
                  <span>
                    {check.value} · {check.limit}
                  </span>
                ) : (
                  <span className="tabular-nums">
                    {check.value} {check.ok ? "≤" : ">"} {check.limit}
                  </span>
                )}{" "}
                <span className={check.ok ? "font-semibold text-success" : "font-semibold text-error"}>
                  {check.ok ? "✓" : "✗"}
                </span>
                {check.note && <span className="block text-base-content/70">{check.note}</span>}
              </li>
            ))}
          </ul>
        </dd>

        <dt className="font-medium text-base-content/70">Contract answer</dt>
        <dd className="m-0 break-words">
          {details.contractAnswer ? (
            <code
              className={`rounded px-1.5 py-0.5 font-mono ${accepted ? "bg-success/10 text-success" : "bg-error/10 text-error"}`}
            >
              {details.contractAnswer}
            </code>
          ) : (
            "Waiting"
          )}{" "}
          <span className="text-base-content/70">from {details.source}</span>
        </dd>
      </dl>
      <p className="m-0 mt-2 text-base-content/70">
        Simulated with eth_call on {onSepolia ? "Sepolia" : "this network"}. Nothing was sent.{" "}
        {vaultUrl && (
          <a className="link" href={vaultUrl} target="_blank" rel="noopener noreferrer">
            TradeVault on Sepolia Etherscan
          </a>
        )}
      </p>
    </div>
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

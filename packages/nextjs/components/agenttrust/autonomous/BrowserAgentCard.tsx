"use client";

import { useEffect, useRef, useState } from "react";
import { type Address, type Hex, formatEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { useAccount, useBalance, useConfig, usePublicClient, useReadContract } from "wagmi";
import { getAccount, sendTransaction, watchAccount } from "wagmi/actions";
import {
  ArrowPathIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  MinusCircleIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import { AgentIcon } from "~~/components/agenttrust/AgentIcon";
import {
  type ActivityStatusBadge,
  activityStatusBadges,
  resolveActivityAgentRows,
} from "~~/components/agenttrust/autonomous/activity-presentation";
import {
  type BrowserAgentScope,
  browserAgentStorageKey,
  createBrowserAgent,
  deleteBrowserAgent,
  loadBrowserAgent,
  loadBrowserRounds,
  saveBrowserRounds,
} from "~~/lib/autonomous/browser-agent-store";
import {
  BROWSER_AGENT_FUND_WEI,
  BROWSER_AGENT_INTERVAL_MS,
  browserAgentAbi,
  browserAgentChain,
  browserAgentStatus,
  browserRunnerConfig,
  createBrowserRunner,
  withdrawBrowserGas,
} from "~~/lib/autonomous/browser-runner";
import { initialRunnerState, runRound } from "~~/lib/autonomous/runner-core";
import type { AutonomousLogEntry, AutonomousLogStatus } from "~~/lib/autonomous/types";
import { readableReasons } from "~~/lib/explain/reason-label";
import { explorerTxUrl } from "~~/lib/explorer";
import { nowUnixSeconds } from "~~/lib/time";
import type { RiskProfile } from "~~/lib/types";

type Session = { cancel: AbortController; timer?: ReturnType<typeof setTimeout> };
const statusLabel = {
  "no agent": "No agent",
  "needs gas": "Needs test ETH for gas",
  "needs policy for this agent": "Needs a policy for this agent",
  ready: "Ready",
  running: "Running",
  "policy expired": "Policy expired",
};

export function BrowserAgentCard({
  vault,
  onRunningChange,
  onAgentChange,
}: {
  vault?: Address;
  onRunningChange?: (running: boolean) => void;
  onAgentChange?: (agent: Address | null) => void;
}) {
  const { address, chainId } = useAccount();
  const chain = browserAgentChain(chainId);

  useEffect(() => {
    if (!address || !chain) {
      onRunningChange?.(false);
      onAgentChange?.(null);
    }
  }, [address, chain, onAgentChange, onRunningChange]);

  return (
    <section aria-label="Run the agent in this browser" className="card border border-base-300 bg-base-100 shadow-sm">
      <div className="card-body gap-3 p-5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <AgentIcon className="size-5" />
          </div>
          <h2 className="m-0 text-base font-semibold">Run the agent in this browser</h2>
        </div>
        <p className="m-0 text-sm">
          This agent&apos;s key is created and kept only in this browser. It never reaches our server. It holds a little
          test ETH for gas and can trade only inside your on-chain policy. Closing this tab stops the agent.
        </p>
        <p className="m-0 text-sm">Browser agents have no ENS name. Their results are stored here.</p>
        {address && chain ? (
          <BrowserAgentControls
            key={`${address.toLowerCase()}:${chain.id}`}
            user={address as Hex}
            chain={chain}
            vault={vault}
            onRunningChange={onRunningChange}
            onAgentChange={onAgentChange}
          />
        ) : (
          <p className="m-0 text-sm">
            {address ? "Switch to Sepolia to use this card." : "Connect a test wallet to begin."}
          </p>
        )}
      </div>
    </section>
  );
}

function BrowserAgentControls({
  user,
  chain,
  vault,
  onRunningChange,
  onAgentChange,
}: {
  user: Hex;
  chain: NonNullable<ReturnType<typeof browserAgentChain>>;
  vault?: Address;
  onRunningChange?: (running: boolean) => void;
  onAgentChange?: (agent: Address | null) => void;
}) {
  const config = useConfig();
  const client = usePublicClient({ chainId: chain.id });
  const scope: BrowserAgentScope = { user, chainId: chain.id };
  const storageKey = browserAgentStorageKey(scope);
  const [privateKey, setPrivateKey] = useState<Hex | null>(null);
  const [rounds, setRounds] = useState<AutonomousLogEntry[]>([]);
  const [risk, setRisk] = useState<RiskProfile>("medium");
  const [now, setNow] = useState(nowUnixSeconds);
  const [working, setWorking] = useState(false);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState("");
  const session = useRef<Session | null>(null);
  const mounted = useRef(false);
  const busy = useRef(false);
  const agent = privateKey ? (privateKeyToAccount(privateKey).address as Hex) : undefined;

  useEffect(() => {
    onAgentChange?.(agent ?? null);
  }, [agent, onAgentChange]);

  useEffect(() => {
    onRunningChange?.(running);
    return () => onRunningChange?.(false);
  }, [running, onRunningChange]);

  const balance = useBalance({
    address: agent,
    chainId: chain.id,
    query: { enabled: Boolean(agent), refetchInterval: 5_000 },
  });
  const { data: rawPolicy, isSuccess: policyReady } = useReadContract({
    abi: browserAgentAbi,
    address: vault,
    functionName: "policies",
    args: [user],
    chainId: chain.id,
    query: { enabled: Boolean(vault && agent), refetchInterval: 5_000 },
  });
  const policy = rawPolicy && { agent: rawPolicy[0], validUntil: Number(rawPolicy[5]) };
  const status = browserAgentStatus({ agent, balance: balance.data?.value, policy, now, running });

  function cancel(current: Session) {
    current.cancel.abort();
    clearTimeout(current.timer);
  }

  useEffect(() => {
    mounted.current = true;
    function load() {
      const scope = { user, chainId: chain.id };
      try {
        setPrivateKey(loadBrowserAgent(window.localStorage, scope));
        setRounds(loadBrowserRounds(window.localStorage, scope));
      } catch {
        setNotice("Browser storage is unavailable.");
      }
    }
    load();
    const timer = setInterval(() => setNow(nowUnixSeconds()), 5_000);
    function storageChanged(event: StorageEvent) {
      if (event.key !== null && event.key !== storageKey) return;
      if (session.current) cancel(session.current);
      setRunning(false);
      load();
    }
    window.addEventListener("storage", storageChanged);
    const unwatch = watchAccount(config, {
      onChange(account) {
        if (account.address?.toLowerCase() === user.toLowerCase() && account.chainId === chain.id) return;
        if (session.current) cancel(session.current);
        setRunning(false);
      },
    });
    return () => {
      mounted.current = false;
      clearInterval(timer);
      window.removeEventListener("storage", storageChanged);
      unwatch();
      if (session.current) cancel(session.current);
    };
  }, [user, chain.id, config, storageKey]);

  function currentWallet() {
    const connected = getAccount(config);
    return mounted.current && connected.address?.toLowerCase() === user.toLowerCase() && connected.chainId === chain.id;
  }

  function stillOwnsKey(key: Hex) {
    try {
      return currentWallet() && loadBrowserAgent(window.localStorage, scope) === key;
    } catch {
      return false;
    }
  }

  async function exclusive(action: () => Promise<void>) {
    if (busy.current || session.current) return;
    busy.current = true;
    setWorking(true);
    setNotice("");
    try {
      if (!navigator.locks) throw new Error("Browser lock unavailable");
      await navigator.locks.request(storageKey, { ifAvailable: true }, async lock => {
        if (!lock) {
          setNotice("This agent is busy in another tab.");
          return;
        }
        if (currentWallet()) await action();
      });
    } catch {
      if (mounted.current) setNotice("The action could not finish. Check your wallet and try again.");
    } finally {
      busy.current = false;
      if (mounted.current) setWorking(false);
    }
  }

  function start() {
    if (!agent || !privateKey || !client || !vault || !rawPolicy || status !== "ready" || working || session.current)
      return;
    if (!navigator.locks) {
      setNotice("This browser cannot safely coordinate an agent between tabs.");
      return;
    }
    if (!stillOwnsKey(privateKey)) return;
    const current = { cancel: new AbortController() } as Session;
    const { signal } = current.cancel;
    session.current = current;
    setRunning(true);
    setNotice("");
    const active = () => !signal.aborted && session.current === current && stillOwnsKey(privateKey);
    const deps = createBrowserRunner({
      publicClient: client,
      chain,
      privateKey,
      vault,
      scope,
      signal,
      active,
      async appendLog(entry) {
        if (!stillOwnsKey(privateKey)) return;
        const entries = [entry, ...loadBrowserRounds(window.localStorage, scope)].slice(0, 50);
        setRounds(entries);
        try {
          saveBrowserRounds(window.localStorage, scope, entries);
        } catch {
          setNotice("The browser could not save the latest round.");
        }
      },
    });
    const runnerConfig = browserRunnerConfig(scope, agent, rawPolicy[1], risk);
    void navigator.locks
      .request(storageKey, { ifAvailable: true }, async lock => {
        if (!lock) {
          if (mounted.current) setNotice("This agent is already running in another tab.");
          return;
        }
        let state = initialRunnerState;
        while (active()) {
          const result = await runRound(runnerConfig, deps, state);
          state = result.state;
          if (result.stop || !active()) break;
          await new Promise<void>(resolve => {
            function resume() {
              signal.removeEventListener("abort", resume);
              resolve();
            }
            signal.addEventListener("abort", resume, { once: true });
            current.timer = setTimeout(resume, BROWSER_AGENT_INTERVAL_MS);
          });
        }
      })
      .catch(() => {
        if (mounted.current) setNotice("The agent could not finish its run.");
      })
      .finally(() => {
        if (session.current === current) session.current = null;
        if (mounted.current) setRunning(false);
      });
  }

  function stop() {
    if (session.current) cancel(session.current);
    setRunning(false);
    setNotice("Agent stopped. A transaction already submitted can still confirm.");
  }

  async function copy() {
    if (!agent) return;
    try {
      await navigator.clipboard.writeText(agent);
      setNotice("Agent address copied.");
    } catch {
      setNotice("Select and copy the agent address shown above.");
    }
  }

  const busyAction = working || running;
  return (
    <>
      <p className="m-0 text-sm" role="status">
        {statusLabel[status]}
      </p>
      {agent ? (
        <>
          <p className="m-0 flex flex-wrap items-center gap-2 text-sm">
            <code className="break-all">{agent}</code>
            <button className="btn btn-ghost btn-xs" type="button" onClick={() => void copy()}>
              Copy
            </button>
          </p>
          <p className="m-0 text-sm">
            Gas balance {balance.data ? `${formatEther(balance.data.value)} test ETH` : "loading…"}
          </p>
          <p className="m-0 text-sm">Use this address in the policy form to authorize the browser agent.</p>
          <label className="flex flex-wrap items-center gap-2 text-sm">
            Risk profile
            <select
              className="select select-sm"
              value={risk}
              disabled={busyAction}
              onChange={e => setRisk(e.target.value as RiskProfile)}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn btn-outline btn-sm"
              type="button"
              disabled={!client || busyAction}
              onClick={() =>
                void exclusive(async () => {
                  if (!client || !privateKey || !stillOwnsKey(privateKey)) return;
                  const hash = await sendTransaction(config, {
                    account: user,
                    chainId: chain.id,
                    to: agent,
                    value: BROWSER_AGENT_FUND_WEI,
                  });
                  const receipt = await client.waitForTransactionReceipt({ hash, timeout: 120_000 });
                  if (receipt.status !== "success") throw new Error("Funding reverted");
                  await balance.refetch();
                  if (currentWallet()) setNotice("Agent funded.");
                })
              }
            >
              Fund agent (0.002 test ETH)
            </button>
            <button
              className="btn btn-primary btn-sm"
              type="button"
              disabled={working || status !== "ready" || !client || !vault}
              onClick={start}
            >
              Start agent
            </button>
            <button className="btn btn-outline btn-sm" type="button" disabled={!running} onClick={stop}>
              Stop agent
            </button>
          </div>
          {policy?.agent.toLowerCase() === agent.toLowerCase() && (
            <p className="m-0 text-sm text-warning">Revoke this agent&apos;s policy before deleting its key.</p>
          )}
          <button
            className="btn btn-outline btn-sm self-start"
            type="button"
            disabled={!client || busyAction || !policyReady}
            onClick={() => {
              if (
                !window.confirm(
                  "Return test ETH to this wallet and permanently delete this browser agent? Revoke any policy that still names it first.",
                )
              )
                return;
              void exclusive(async () => {
                if (!client || !privateKey || !stillOwnsKey(privateKey)) return;
                await withdrawBrowserGas({ publicClient: client, chain, privateKey }, user, () =>
                  stillOwnsKey(privateKey),
                );
                deleteBrowserAgent(window.localStorage, scope, privateKey);
                if (currentWallet()) {
                  setPrivateKey(null);
                  setNotice("Agent deleted after recovering any test ETH.");
                }
              });
            }}
          >
            Withdraw gas and delete agent
          </button>
        </>
      ) : (
        <button
          className="btn btn-primary btn-sm self-start"
          type="button"
          disabled={working}
          onClick={() =>
            void exclusive(async () => {
              setPrivateKey(createBrowserAgent(window.localStorage, scope));
            })
          }
        >
          Create my agent
        </button>
      )}
      {notice && (
        <p className="m-0 text-sm" role="status">
          {notice}
        </p>
      )}
      <BrowserRounds rounds={rounds} chainId={chain.id} />
    </>
  );
}

const browserVoteClasses = { YES: "badge-success", NO: "badge-error", ABSTAIN: "badge-warning" } as const;
const browserStatusClasses: Record<AutonomousLogStatus, string> = {
  CONFIRMED: "badge-success",
  SUBMITTED: "badge-secondary",
  NO_TRADE: "badge-ghost",
  SIMULATION_FAILED: "badge-warning",
  REVERTED: "badge-error",
  ERROR: "badge-error",
};
const browserStatusIconStyles: Record<AutonomousLogStatus, string> = {
  CONFIRMED: "bg-success/15 text-success",
  SUBMITTED: "bg-primary/10 text-primary",
  NO_TRADE: "bg-base-200 text-base-content/70",
  SIMULATION_FAILED: "bg-warning/15 text-warning",
  REVERTED: "bg-error/15 text-error",
  ERROR: "bg-error/15 text-error",
};

function BrowserRoundIcon({ status }: { status: AutonomousLogStatus }) {
  const cls = "h-4 w-4";
  switch (status) {
    case "CONFIRMED":
      return <CheckCircleIcon className={cls} aria-hidden="true" />;
    case "SUBMITTED":
      return <ArrowPathIcon className={cls} aria-hidden="true" />;
    case "SIMULATION_FAILED":
      return <ExclamationTriangleIcon className={cls} aria-hidden="true" />;
    case "REVERTED":
    case "ERROR":
      return <XCircleIcon className={cls} aria-hidden="true" />;
    case "NO_TRADE":
    default:
      return <MinusCircleIcon className={cls} aria-hidden="true" />;
  }
}

function browserBadgeClass(tone: ActivityStatusBadge["tone"]): string {
  return tone === "outline" ? "badge-outline" : browserStatusClasses[tone];
}

function BrowserRounds({ rounds, chainId }: { rounds: AutonomousLogEntry[]; chainId: number }) {
  if (!rounds.length) return null;
  return (
    <div className="min-w-0">
      <h3 className="m-0 mb-2.5 text-sm font-semibold">Browser agent activity</h3>
      <ol className="m-0 flex list-none flex-col gap-3 p-0 text-sm">
        {rounds.map((entry, index) => {
          const url = explorerTxUrl(chainId, entry.txHash);
          const badges = activityStatusBadges(entry);
          const agentRows = resolveActivityAgentRows(entry.votes, []);
          return (
            <li
              key={`${entry.at}:${entry.status}:${index}`}
              className="flex items-start gap-3 rounded-xl border border-base-300 bg-base-100 p-4 text-sm"
            >
              <div
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${browserStatusIconStyles[entry.status]}`}
              >
                <BrowserRoundIcon status={entry.status} />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="m-0 font-medium text-base-content">{entry.message}</p>
                    <time
                      dateTime={new Date(entry.at * 1_000).toISOString()}
                      className="mt-0.5 block text-xs tabular-nums text-base-content/60"
                    >
                      {new Date(entry.at * 1_000).toLocaleString()}
                    </time>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {badges.map(b => (
                      <span key={b.label} className={`badge badge-sm rounded-full ${browserBadgeClass(b.tone)}`}>
                        {b.label}
                      </span>
                    ))}
                  </div>
                </div>

                {agentRows.length > 0 ? (
                  <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Agent votes">
                    {agentRows.map(row => (
                      <span key={row.agent} className={`badge badge-sm rounded-full ${browserVoteClasses[row.vote]}`}>
                        {row.agent} {row.vote}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="mt-2.5">
                    <span className="badge badge-sm badge-ghost rounded-full">No votes</span>
                  </div>
                )}

                {readableReasons(entry.reasonCodes).length > 0 && (
                  <p className="m-0 mt-2 break-words text-xs text-base-content/70">
                    Reason: {readableReasons(entry.reasonCodes).join(" ")}
                  </p>
                )}

                {url && (
                  <a className="link mt-2 inline-block text-xs" href={url} target="_blank" rel="noreferrer">
                    View transaction on Sepolia Etherscan
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

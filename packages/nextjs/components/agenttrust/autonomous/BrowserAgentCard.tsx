"use client";

import { useEffect, useRef, useState } from "react";
import { type Address, type Hex, formatEther } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { useAccount, useBalance, useConfig, usePublicClient, useReadContract } from "wagmi";
import { getAccount, sendTransaction, watchAccount } from "wagmi/actions";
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
import type { AutonomousLogEntry } from "~~/lib/autonomous/types";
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

export function BrowserAgentCard({ vault }: { vault?: Address }) {
  const { address, chainId } = useAccount();
  const chain = browserAgentChain(chainId);
  return (
    <section aria-label="Run the agent in this browser" className="card border border-base-300 bg-base-100">
      <div className="card-body gap-3 p-5">
        <h2 className="card-title">Run the agent in this browser</h2>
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
}: {
  user: Hex;
  chain: NonNullable<ReturnType<typeof browserAgentChain>>;
  vault?: Address;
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

function BrowserRounds({ rounds, chainId }: { rounds: AutonomousLogEntry[]; chainId: number }) {
  if (!rounds.length) return null;
  return (
    <div className="min-w-0">
      <h3 className="font-semibold">Browser agent activity</h3>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
        {rounds.map((entry, index) => {
          const url = explorerTxUrl(chainId, entry.txHash);
          return (
            <li key={`${entry.at}:${entry.status}:${index}`} className="break-words rounded border border-base-300 p-2">
              <div className="flex flex-wrap gap-2">
                <time dateTime={new Date(entry.at * 1_000).toISOString()}>
                  {new Date(entry.at * 1_000).toLocaleString()}
                </time>
                <span className="font-semibold">{entry.status}</span>
                {entry.decision && <span>{entry.decision}</span>}
                {url && (
                  <a className="link" href={url} target="_blank" rel="noreferrer">
                    Sepolia Etherscan
                  </a>
                )}
              </div>
              {entry.votes && (
                <div>
                  Market {entry.votes.market} · Risk {entry.votes.risk} · Cost {entry.votes.cost}
                </div>
              )}
              <div>
                {entry.message} {entry.reasonCodes?.join(", ")}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

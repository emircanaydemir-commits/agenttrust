"use client";

import { useEffect, useState } from "react";
import { type Address, formatUnits, zeroAddress } from "viem";
import { useAccount, useChainId } from "wagmi";
import { CheckIcon, ClipboardDocumentIcon } from "@heroicons/react/24/outline";
import { AgentIcon } from "~~/components/agenttrust/AgentIcon";
import {
  resolveAgentBadgePresentation,
  verificationBadgeInfo,
} from "~~/components/agenttrust/autonomous/AgentIdentityBadge";
import {
  useConfiguredAgentEns,
  useVerifiedAgentIdentity,
} from "~~/components/agenttrust/autonomous/useAgentEnsIdentity";
import { useDeployedContractInfo, useScaffoldReadContract } from "~~/hooks/scaffold-eth";
import { PRICE_X6_DECIMALS, USDC_DECIMALS } from "~~/lib/constants";
import { sepoliaEnsAppUrl, shortAddress } from "~~/lib/ens/agent-identity";
import { nowUnixSeconds } from "~~/lib/time";
import type { AllowedChainIds } from "~~/utils/scaffold-eth";

/**
 * T28 / T52: autonomous policy status (ARCHITECTURE.md 10.4).
 * Reads TradeVault.policies / spentToday / spentDay (T25) with useScaffoldReadContract, so the
 * address and ABI come from deployedContracts.ts and the values refresh on every new block.
 * No extra chain reads are added here.
 */

const SECONDS_PER_DAY = 86_400;

export type PolicyTuple = readonly [Address, bigint, bigint, bigint, number, bigint];

export type RunnerStatusView =
  | { state: "none" }
  | {
      state: "active" | "expired";
      agent: Address;
      maxAmountPerTrade: bigint;
      dailyLimit: bigint;
      maxUsdcPerEthX6: bigint;
      maxSlippageBps: number;
      validUntil: number;
      remainingS: number;
      spentToday: bigint;
      remainingToday: bigint;
    };

export type PolicyBadgeState = "active" | "none" | "expired" | "paused";

export interface PolicyStatusBadge {
  label: "Active" | "Not yet active" | "Expired" | "Paused";
  className: string;
}

export interface BrowserRunningBadge {
  label: "Browser agent running";
  className: string;
}

/**
 * Maps policy state to a pill badge. Never claims "Running" for an external CLI runner because
 * the browser cannot know whether a local terminal runner is currently active.
 */
export function policyStatusBadge(state: PolicyBadgeState): PolicyStatusBadge {
  switch (state) {
    case "active":
      return { label: "Active", className: "badge-success" };
    case "expired":
      return { label: "Expired", className: "badge-warning" };
    case "paused":
      return { label: "Paused", className: "badge-warning" };
    case "none":
      return { label: "Not yet active", className: "badge-ghost" };
  }
}

/**
 * Returns a running pill badge ONLY when the browser-managed agent is actively running.
 * Returns null otherwise.
 */
export function browserAgentRunningBadge(browserAgentRunning: boolean): BrowserRunningBadge | null {
  return browserAgentRunning ? { label: "Browser agent running", className: "badge-primary" } : null;
}

/**
 * Pure status derivation, mirroring TradeVault.executeBuyFor:
 * - no policy (never set or revoked) -> "none" (inactive)
 * - block.timestamp > validUntil -> "expired" (inactive)
 * - today's spend counts only if spentDay == floor(now / 1 day), exactly like the contract.
 */
export function deriveRunnerStatus(
  policy: PolicyTuple | undefined,
  spentToday: bigint | undefined,
  spentDay: bigint | undefined,
  now: number,
): RunnerStatusView {
  if (!policy || policy[0] === zeroAddress) return { state: "none" };
  const [agent, maxAmountPerTrade, dailyLimit, maxUsdcPerEthX6, maxSlippageBps, validUntilRaw] = policy;
  const validUntil = Number(validUntilRaw);
  const today = BigInt(Math.floor(now / SECONDS_PER_DAY));
  const spent = spentDay !== undefined && spentDay === today ? (spentToday ?? 0n) : 0n;
  const remainingToday = dailyLimit > spent ? dailyLimit - spent : 0n;
  return {
    state: now > validUntil ? "expired" : "active",
    agent,
    maxAmountPerTrade,
    dailyLimit,
    maxUsdcPerEthX6,
    maxSlippageBps: Number(maxSlippageBps),
    validUntil,
    remainingS: Math.max(0, validUntil - now),
    spentToday: spent,
    remainingToday,
  };
}

/** "2d 3h", "3h 12m", "4m 05s", "0s". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3_600);
  const m = Math.floor((s % 3_600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${String(sec).padStart(2, "0")}s`;
  return `${sec}s`;
}

const usdc = (v: bigint) => `${formatUnits(v, USDC_DECIMALS)} USDC`;

/** @param user policy owner; defaults to the connected wallet. */
export function RunnerStatus({
  user,
  candidateEnsName,
  paused = false,
  browserAgentRunning = false,
  browserAgentAddress = null,
  approvedAllowanceUsdc6 = null,
}: {
  user?: Address;
  candidateEnsName?: string | null;
  paused?: boolean;
  browserAgentRunning?: boolean;
  browserAgentAddress?: Address | null;
  approvedAllowanceUsdc6?: bigint | null;
}) {
  const { address } = useAccount();
  const chainId = useChainId() as AllowedChainIds;
  const owner = user ?? address;
  const { data: vaultInfo } = useDeployedContractInfo({ contractName: "TradeVault", chainId });
  const vault = vaultInfo?.address;

  const [now, setNow] = useState(nowUnixSeconds());
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(nowUnixSeconds()), 1_000);
    return () => clearInterval(timer);
  }, []);

  // Existing onchain reads only (policies, spentToday, spentDay); no new RPC calls.
  const args = [owner] as const;
  const policyRead = useScaffoldReadContract({ contractName: "TradeVault", functionName: "policies", args, chainId });
  const spentTodayRead = useScaffoldReadContract({
    contractName: "TradeVault",
    functionName: "spentToday",
    args,
    chainId,
  });
  const spentDayRead = useScaffoldReadContract({ contractName: "TradeVault", functionName: "spentDay", args, chainId });

  const enabled = Boolean(vault && owner);
  const error = policyRead.error ?? spentTodayRead.error ?? spentDayRead.error;
  const isLoading = policyRead.isLoading || spentTodayRead.isLoading || spentDayRead.isLoading;
  const data =
    policyRead.data !== undefined && spentTodayRead.data !== undefined && spentDayRead.data !== undefined
      ? ([policyRead.data, spentTodayRead.data, spentDayRead.data] as const)
      : undefined;

  const view = data ? deriveRunnerStatus(data[0] as PolicyTuple, data[1], data[2], now) : undefined;
  const configuredEnsName = useConfiguredAgentEns();
  const ensCandidate = candidateEnsName ?? configuredEnsName;
  const { identity: agentIdentity } = useVerifiedAgentIdentity(
    view && view.state !== "none" ? view.agent : undefined,
    ensCandidate,
  );

  const badgeState: PolicyBadgeState | null = view ? (view.state === "active" && paused ? "paused" : view.state) : null;
  const statusBadge = badgeState ? policyStatusBadge(badgeState) : null;
  const runningBadge = browserAgentRunningBadge(browserAgentRunning);
  const agentDisplay =
    view && view.state !== "none"
      ? resolveAgentBadgePresentation({ agent: view.agent, identity: agentIdentity, browserAgentAddress })
      : null;

  async function copyAgent(addr: Address) {
    try {
      await navigator.clipboard.writeText(addr);
      setCopied(true);
      setTimeout(() => setCopied(false), 1_500);
    } catch {
      // Clipboard unavailable; ignore quietly.
    }
  }

  return (
    <section aria-label="Autonomous runner status" className="card border border-base-300 bg-base-100 shadow-sm">
      <div className="card-body gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <AgentIcon className="size-5" />
            </div>
            <h2 className="m-0 text-base font-semibold">Runner status</h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {statusBadge && (
              <span role="status" className={`badge badge-sm rounded-full ${statusBadge.className}`}>
                {statusBadge.label}
              </span>
            )}
            {runningBadge && (
              <span role="status" className={`badge badge-sm rounded-full ${runningBadge.className}`}>
                {runningBadge.label}
              </span>
            )}
          </div>
        </div>

        {!owner && (
          <p className="m-0 text-sm text-base-content/70">Connect your wallet to see the agent policy status.</p>
        )}
        {owner && !vault && (
          <p className="m-0 text-sm text-base-content/70">TradeVault is unavailable on this network.</p>
        )}
        {enabled && isLoading && <p className="m-0 text-sm text-base-content/70">Reading policy from TradeVault…</p>}
        {enabled && error && (
          <p role="alert" className="alert alert-error m-0 py-2 text-sm">
            Policy status could not be read on this deployment (it needs the T25 TradeVault).
          </p>
        )}

        {view?.state === "none" && (
          <div className="flex flex-col gap-2.5">
            <div className="rounded-lg border border-base-300 bg-base-200/30 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-base-content/70">Policy</span>
                <span className="badge badge-sm badge-ghost rounded-full">Not yet active</span>
              </div>
              <p className="m-0 mt-1.5 text-xs text-base-content/70">
                No agent policy is set, or it was revoked. The agent cannot trade.
              </p>
            </div>
            {approvedAllowanceUsdc6 !== null && (
              <div className="rounded-lg border border-base-300 bg-base-200/30 p-3">
                <div className="text-xs text-base-content/70">USDC allowance (approved step 1)</div>
                <div className="mt-0.5 text-sm font-medium tabular-nums">{usdc(approvedAllowanceUsdc6)}</div>
              </div>
            )}
          </div>
        )}

        {view && view.state !== "none" && (
          <div className="flex flex-col gap-3">
            {view.state === "expired" && (
              <p role="status" className="alert alert-warning m-0 py-2 text-xs">
                The policy expired. The agent cannot trade until you set a new policy.
              </p>
            )}

            {/* Agent row with short address or verified ENS name + Copy */}
            <div className="rounded-lg border border-base-300 bg-base-200/30 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-base-content/70">Agent</span>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs gap-1"
                  onClick={() => void copyAgent(view.agent)}
                  aria-label="Copy agent address"
                >
                  {copied ? (
                    <>
                      <CheckIcon className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <ClipboardDocumentIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                {agentDisplay?.kind === "browser-agent" ? (
                  <span className="badge badge-sm badge-ghost rounded-full">{agentDisplay.label}</span>
                ) : agentDisplay?.kind === "ens" ? (
                  <>
                    <a
                      href={sepoliaEnsAppUrl(agentDisplay.name)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link font-medium"
                    >
                      {agentDisplay.name}
                    </a>
                    <span
                      className={`badge badge-xs rounded-full ${verificationBadgeInfo(agentDisplay.status).className}`}
                    >
                      {verificationBadgeInfo(agentDisplay.status).label}
                    </span>
                  </>
                ) : (
                  <code className="font-mono text-sm font-medium">{shortAddress(view.agent)}</code>
                )}
              </div>
              {(agentDisplay?.kind === "ens" || agentDisplay?.kind === "browser-agent") && (
                <div className="mt-0.5 font-mono text-xs text-base-content/60">{shortAddress(view.agent)}</div>
              )}
            </div>

            {/* Policy + Allowance / Daily budget boxes */}
            <dl className="m-0 grid grid-cols-2 gap-2.5 text-sm tabular-nums">
              <div className="rounded-lg border border-base-300 bg-base-200/30 p-3">
                <dt className="text-xs text-base-content/70">Policy</dt>
                <dd className="m-0 mt-1 flex flex-wrap items-center gap-1.5">
                  {statusBadge && (
                    <span className={`badge badge-xs rounded-full ${statusBadge.className}`}>{statusBadge.label}</span>
                  )}
                  <span className="text-xs text-base-content/70">
                    {view.state === "active" ? formatDuration(view.remainingS) : "expired"}
                  </span>
                </dd>
              </div>

              <div className="rounded-lg border border-base-300 bg-base-200/30 p-3">
                <dt className="text-xs text-base-content/70">USDC allowance</dt>
                <dd className="m-0 mt-1 font-medium">
                  {approvedAllowanceUsdc6 !== null
                    ? usdc(approvedAllowanceUsdc6)
                    : `Up to ${usdc(view.dailyLimit)}/day`}
                </dd>
              </div>

              <div className="col-span-2 rounded-lg border border-base-300 bg-base-200/30 p-3">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-xs text-base-content/70">Spent today (UTC)</dt>
                  <span className="text-xs text-base-content/60">Left: {usdc(view.remainingToday)}</span>
                </div>
                <dd className="m-0 mt-1 font-medium">
                  {usdc(view.spentToday)} / {usdc(view.dailyLimit)}
                </dd>
                <progress
                  className="progress progress-primary mt-1.5 w-full"
                  value={Number(view.spentToday)}
                  max={Number(view.dailyLimit) || 1}
                  aria-label="Daily spend"
                />
              </div>

              <div className="rounded-lg border border-base-300 bg-base-200/30 p-3">
                <dt className="text-xs text-base-content/70">Per-trade limit</dt>
                <dd className="m-0 mt-0.5 font-medium">{usdc(view.maxAmountPerTrade)}</dd>
              </div>

              <div className="rounded-lg border border-base-300 bg-base-200/30 p-3">
                <dt className="text-xs text-base-content/70">Max price</dt>
                <dd className="m-0 mt-0.5 font-medium">
                  {formatUnits(view.maxUsdcPerEthX6, PRICE_X6_DECIMALS)} USDC/ETH
                </dd>
              </div>

              <div className="rounded-lg border border-base-300 bg-base-200/30 p-3">
                <dt className="text-xs text-base-content/70">Max slippage</dt>
                <dd className="m-0 mt-0.5 font-medium">{formatUnits(BigInt(view.maxSlippageBps), 2)}%</dd>
              </div>

              <div className="rounded-lg border border-base-300 bg-base-200/30 p-3">
                <dt className="text-xs text-base-content/70">Expires</dt>
                <dd className="m-0 mt-0.5 text-xs font-medium">{new Date(view.validUntil * 1000).toLocaleString()}</dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    </section>
  );
}

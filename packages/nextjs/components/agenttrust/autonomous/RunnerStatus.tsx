"use client";

import { useEffect, useState } from "react";
import { type Address, formatUnits, zeroAddress } from "viem";
import { useAccount, useChainId } from "wagmi";
import { AgentIdentityBadge } from "~~/components/agenttrust/autonomous/AgentIdentityBadge";
import {
  useConfiguredAgentEns,
  useVerifiedAgentIdentity,
} from "~~/components/agenttrust/autonomous/useAgentEnsIdentity";
import { useDeployedContractInfo, useScaffoldReadContract } from "~~/hooks/scaffold-eth";
import { PRICE_X6_DECIMALS, USDC_DECIMALS } from "~~/lib/constants";
import { nowUnixSeconds } from "~~/lib/time";
import type { AllowedChainIds } from "~~/utils/scaffold-eth";

/**
 * T28: autonomous policy status (ARCHITECTURE.md 10.4).
 * Reads TradeVault.policies / spentToday / spentDay (T25) with useScaffoldReadContract, so the
 * address and ABI come from deployedContracts.ts and the values refresh on every new block.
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
export function RunnerStatus({ user, candidateEnsName }: { user?: Address; candidateEnsName?: string | null }) {
  const { address } = useAccount();
  const chainId = useChainId() as AllowedChainIds;
  const owner = user ?? address;
  const { data: vaultInfo } = useDeployedContractInfo({ contractName: "TradeVault", chainId });
  const vault = vaultInfo?.address;

  const [now, setNow] = useState(nowUnixSeconds());
  useEffect(() => {
    const timer = setInterval(() => setNow(nowUnixSeconds()), 1_000);
    return () => clearInterval(timer);
  }, []);

  // args with undefined disable the read until a wallet is known; values refresh on every block (watch).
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

  return (
    <section aria-label="Autonomous runner status" className="card border border-base-300 bg-base-100">
      <div className="card-body gap-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="card-title">Runner status</h2>
          {view && (
            <span
              role="status"
              className={`badge ${view.state === "active" ? "badge-success" : "badge-ghost"}`}
              title={
                view.state === "expired" ? "Policy expired" : view.state === "none" ? "No policy" : "Policy active"
              }
            >
              {view.state === "active" ? "Active" : "Inactive"}
            </span>
          )}
        </div>

        {!owner && <p className="m-0 text-sm">Connect your wallet to see the agent policy status.</p>}
        {owner && !vault && <p className="m-0 text-sm">TradeVault is unavailable on this network.</p>}
        {enabled && isLoading && <p className="m-0 text-sm">Reading policy from TradeVault…</p>}
        {enabled && error && (
          <p role="alert" className="alert alert-error py-2 text-sm">
            Policy status could not be read on this deployment (it needs the T25 TradeVault).
          </p>
        )}

        {view?.state === "none" && (
          <p className="m-0 text-sm">No agent policy is set, or it was revoked. The agent cannot trade.</p>
        )}

        {view && view.state !== "none" && (
          <>
            {view.state === "expired" && (
              <p role="status" className="m-0 text-sm text-warning">
                The policy expired. The agent cannot trade until you set a new policy.
              </p>
            )}
            <dl className="grid gap-x-6 gap-y-2 text-sm tabular-nums sm:grid-cols-2">
              <div>
                <dt className="text-base-content/70">Time remaining</dt>
                <dd className="m-0 font-medium">
                  {view.state === "active" ? formatDuration(view.remainingS) : "expired"}{" "}
                  <span className="text-xs text-base-content/60">
                    (until {new Date(view.validUntil * 1000).toLocaleString()})
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-base-content/70">Spent today (UTC)</dt>
                <dd className="m-0 font-medium">
                  {usdc(view.spentToday)} / {usdc(view.dailyLimit)}
                </dd>
                <progress
                  className="progress progress-primary w-full"
                  value={Number(view.spentToday)}
                  max={Number(view.dailyLimit) || 1}
                  aria-label="Daily spend"
                />
              </div>
              <div>
                <dt className="text-base-content/70">Per-trade limit</dt>
                <dd className="m-0 font-medium">{usdc(view.maxAmountPerTrade)}</dd>
              </div>
              <div>
                <dt className="text-base-content/70">Left today</dt>
                <dd className="m-0 font-medium">{usdc(view.remainingToday)}</dd>
              </div>
              <div>
                <dt className="text-base-content/70">Max price</dt>
                <dd className="m-0 font-medium">{formatUnits(view.maxUsdcPerEthX6, PRICE_X6_DECIMALS)} USDC/ETH</dd>
              </div>
              <div>
                <dt className="text-base-content/70">Max slippage</dt>
                <dd className="m-0 font-medium">{formatUnits(BigInt(view.maxSlippageBps), 2)}%</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-base-content/70">Agent wallet</dt>
                <dd className="m-0">
                  <AgentIdentityBadge agent={view.agent} identity={agentIdentity} />
                </dd>
              </div>
            </dl>
          </>
        )}
      </div>
    </section>
  );
}

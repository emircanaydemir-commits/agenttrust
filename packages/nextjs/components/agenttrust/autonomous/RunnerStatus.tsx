"use client";

import { useEffect, useState } from "react";
import { type Address, formatUnits, parseAbi, zeroAddress } from "viem";
import { hardhat, sepolia } from "viem/chains";
import { useAccount, useChainId, useReadContracts } from "wagmi";
import { PRICE_X6_DECIMALS, USDC_DECIMALS } from "~~/lib/constants";
import { nowUnixSeconds } from "~~/lib/time";
import { contracts } from "~~/utils/scaffold-eth/contract";

/**
 * T28: autonomous policy status (ARCHITECTURE.md 10.4).
 * Reads TradeVault.policies / spentToday / spentDay on-chain (added by T25).
 * Uses a minimal ABI because deployedContracts.ts on main predates T25; once a T25 deployment is
 * regenerated these reads can move to useScaffoldReadContract without changing the output.
 */
export const runnerStatusAbi = parseAbi([
  "function policies(address user) view returns (address agent, uint256 maxAmountPerTrade, uint256 dailyLimit, uint256 maxUsdcPerEthX6, uint16 maxSlippageBps, uint64 validUntil)",
  "function spentToday(address user) view returns (uint256)",
  "function spentDay(address user) view returns (uint256)",
]);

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

/**
 * @param user policy owner; defaults to the connected wallet.
 * @param vaultAddress optional TradeVault override (e.g. a T25 deployment not yet in deployedContracts.ts).
 */
export function RunnerStatus({
  user,
  vaultAddress,
  refreshMs = 10_000,
}: {
  user?: Address;
  vaultAddress?: Address;
  refreshMs?: number;
}) {
  const { address } = useAccount();
  const chainId = useChainId();
  const owner = user ?? address;
  const vault: Address | undefined =
    vaultAddress ??
    (chainId === hardhat.id || chainId === sepolia.id ? contracts?.[chainId]?.TradeVault?.address : undefined);

  const [now, setNow] = useState(nowUnixSeconds());
  useEffect(() => {
    const timer = setInterval(() => setNow(nowUnixSeconds()), 1_000);
    return () => clearInterval(timer);
  }, []);

  const enabled = Boolean(vault && owner);
  const { data, error, isLoading } = useReadContracts({
    allowFailure: false,
    contracts:
      vault && owner
        ? ([
            { address: vault, abi: runnerStatusAbi, functionName: "policies", args: [owner], chainId },
            { address: vault, abi: runnerStatusAbi, functionName: "spentToday", args: [owner], chainId },
            { address: vault, abi: runnerStatusAbi, functionName: "spentDay", args: [owner], chainId },
          ] as const)
        : [],
    query: { enabled, refetchInterval: refreshMs, retry: false },
  });

  const view = data ? deriveRunnerStatus(data[0] as PolicyTuple, data[1] as bigint, data[2] as bigint, now) : undefined;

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
                <dd className="m-0 break-all font-mono text-xs">{view.agent}</dd>
              </div>
            </dl>
          </>
        )}
      </div>
    </section>
  );
}

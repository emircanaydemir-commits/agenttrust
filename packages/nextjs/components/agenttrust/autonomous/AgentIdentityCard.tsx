"use client";

import { useEffect, useState } from "react";
import { type Address, formatUnits } from "viem";
import { sepolia } from "viem/chains";
import { AgentIcon } from "~~/components/agenttrust/AgentIcon";
import { identityCardVerificationDisplay } from "~~/components/agenttrust/autonomous/AgentIdentityBadge";
import { useAgentProfile } from "~~/components/agenttrust/autonomous/useAgentEnsIdentity";
import { useSepoliaEnsClient } from "~~/components/agenttrust/autonomous/useSepoliaEnsClient";
import { USDC_DECIMALS } from "~~/lib/constants";
import { type AgentIdentityStatus, hasAgentProfileData } from "~~/lib/ens/agent-identity";
import { type ReportedTradeMatchStatus, verifyReportedTradeOnChain } from "~~/lib/ens/status-publisher";
import { contracts } from "~~/utils/scaffold-eth/contract";

function sepoliaTxUrl(txHash: `0x${string}`): string {
  return `${sepolia.blockExplorers.default.url}/tx/${txHash}`;
}

/**
 * Displays ENSIP-26 profile metadata (`agent-context`, `agent-endpoint[web]`), Sepolia ENS App
 * link, and the agent's self-reported `agenttrust.status` verified against on-chain SwapExecuted
 * logs for the policy agent (and connected user when known). Never renders when no real ENS data exists.
 */
export function AgentIdentityCard({
  ensName,
  verificationStatus,
  agentAddress,
  userAddress,
}: {
  ensName: string | null | undefined;
  verificationStatus?: AgentIdentityStatus | null;
  agentAddress?: Address | null;
  userAddress?: Address;
}) {
  const sepoliaClient = useSepoliaEnsClient();
  const { profile } = useAgentProfile(ensName);
  const reportedTx = profile?.status?.lastTx ?? null;
  const sepoliaVault = contracts?.[sepolia.id]?.TradeVault?.address;
  const canVerifyTrade = Boolean(reportedTx && sepoliaVault && agentAddress && verificationStatus === "verified");
  const verifyKey = canVerifyTrade ? `${reportedTx}:${agentAddress}:${userAddress ?? ""}` : null;

  const [matchState, setMatchState] = useState<{
    key: string | null;
    status: ReportedTradeMatchStatus | "checking";
  }>({ key: null, status: "checking" });

  useEffect(() => {
    if (!verifyKey || !reportedTx || !sepoliaVault || !agentAddress) {
      setMatchState({ key: null, status: "checking" });
      return;
    }

    let cancelled = false;
    setMatchState({ key: verifyKey, status: "checking" });

    void verifyReportedTradeOnChain(sepoliaClient, reportedTx, sepoliaVault, {
      agentAddress,
      userAddress,
    }).then(result => {
      if (!cancelled) {
        setMatchState({ key: verifyKey, status: result });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [agentAddress, reportedTx, sepoliaClient, sepoliaVault, userAddress, verifyKey]);

  if (!profile || !hasAgentProfileData(profile)) {
    return null;
  }

  const verification = identityCardVerificationDisplay({
    verificationStatus,
    hasWallet: Boolean(userAddress),
    hasPolicy: Boolean(agentAddress),
  });
  const currentMatch = verifyKey && matchState.key === verifyKey ? matchState.status : verifyKey ? "checking" : null;

  return (
    <section aria-label="Agent identity" className="card border border-base-300 bg-base-100">
      <div className="card-body gap-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <AgentIcon className="size-5" />
            </div>
            <h2 className="m-0 text-base font-semibold">Agent identity</h2>
            <span className="font-mono text-sm text-base-content/80">{profile.name}</span>
            {verification.kind === "badge" ? (
              <span className={`badge badge-sm ${verification.className}`}>{verification.label}</span>
            ) : (
              <span className="text-xs text-base-content/60">{verification.text}</span>
            )}
          </div>
          <a href={profile.ensAppUrl} target="_blank" rel="noopener noreferrer" className="link text-xs">
            View on Sepolia ENS App
          </a>
        </div>

        {profile.agentContext && (
          <div>
            <p className="m-0 text-xs uppercase tracking-wide text-base-content/60">Agent context (ENSIP-26)</p>
            <p className="m-0 mt-1 whitespace-pre-wrap text-sm">{profile.agentContext}</p>
          </div>
        )}

        {profile.agentEndpointWeb && (
          <div>
            <p className="m-0 text-xs uppercase tracking-wide text-base-content/60">Web endpoint (ENSIP-26)</p>
            <a
              href={profile.agentEndpointWeb}
              target="_blank"
              rel="noopener noreferrer"
              className="link mt-1 inline-block break-all text-sm"
            >
              {profile.agentEndpointWeb}
            </a>
          </div>
        )}

        {profile.status && (
          <div className="rounded border border-base-300 p-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span>
                Last trade reported by the agent:{" "}
                <a
                  href={sepoliaTxUrl(profile.status.lastTx)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="link font-mono text-xs"
                >
                  {`${profile.status.lastTx.slice(0, 10)}…${profile.status.lastTx.slice(-6)}`}
                </a>
                , {new Date(profile.status.at * 1000).toLocaleString()}
              </span>
              {currentMatch === "matches" && (
                <span className="badge badge-sm badge-success">matches on-chain history</span>
              )}
              {currentMatch === "not_found" && <span className="badge badge-sm badge-warning">not found on-chain</span>}
              {currentMatch === "checking" && <span className="badge badge-sm badge-ghost">checking on-chain…</span>}
            </div>
            <p className="m-0 mt-1 text-xs text-base-content/70 tabular-nums">
              Reported spent today: {formatUnits(BigInt(profile.status.spentTodayUsdc6), USDC_DECIMALS)} USDC · Trades
              in run: {profile.status.trades}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

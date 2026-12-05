"use client";

import { verificationBadgeInfo } from "~~/components/agenttrust/autonomous/AgentIdentityBadge";
import { useAgentProfile } from "~~/components/agenttrust/autonomous/useAgentEnsIdentity";
import { type AgentIdentityStatus, hasAgentProfileData } from "~~/lib/ens/agent-identity";

/**
 * Displays ENSIP-26 profile metadata (`agent-context`, `agent-endpoint[web]`) and Sepolia ENS App
 * link for the active agent name. Never renders when no real ENS data exists (no sample data).
 */
export function AgentIdentityCard({
  ensName,
  verificationStatus,
}: {
  ensName: string | null | undefined;
  verificationStatus?: AgentIdentityStatus | null;
}) {
  const { profile } = useAgentProfile(ensName);

  if (!profile || !hasAgentProfileData(profile)) {
    return null;
  }

  const badge = verificationStatus ? verificationBadgeInfo(verificationStatus) : null;

  return (
    <section aria-label="Agent identity" className="card border border-base-300 bg-base-100">
      <div className="card-body gap-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="card-title">Agent identity</h2>
            <span className="font-mono text-sm text-base-content/80">{profile.name}</span>
            {badge && <span className={`badge badge-sm ${badge.className}`}>{badge.label}</span>}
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
      </div>
    </section>
  );
}

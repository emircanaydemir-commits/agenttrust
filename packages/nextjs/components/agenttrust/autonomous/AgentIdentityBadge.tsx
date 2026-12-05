"use client";

import type { Address } from "viem";
import { type AgentIdentityStatus, type ReverseVerifiedIdentity, sepoliaEnsAppUrl } from "~~/lib/ens/agent-identity";

export function verificationBadgeInfo(status: AgentIdentityStatus): {
  label: "Verified" | "Name mismatch";
  className: string;
} {
  return status === "verified"
    ? { label: "Verified", className: "badge-success" }
    : { label: "Name mismatch", className: "badge-warning" };
}

/**
 * Displays an on-chain agent address alongside its reverse-resolved Sepolia ENS name and
 * forward-verification badge when a reverse record exists. Shows only the address when no name exists.
 */
export function AgentIdentityBadge({ agent, identity }: { agent: Address; identity: ReverseVerifiedIdentity | null }) {
  const badge = identity ? verificationBadgeInfo(identity.status) : null;

  return (
    <div className="flex flex-col gap-1">
      {identity && badge && (
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={sepoliaEnsAppUrl(identity.name)}
            target="_blank"
            rel="noopener noreferrer"
            className="link font-medium"
          >
            {identity.name}
          </a>
          <span className={`badge badge-sm ${badge.className}`}>{badge.label}</span>
        </div>
      )}
      <span className="break-all font-mono text-xs">{agent}</span>
    </div>
  );
}

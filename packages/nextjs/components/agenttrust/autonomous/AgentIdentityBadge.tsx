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

export type IdentityCardVerificationDisplay =
  { kind: "badge"; label: "Verified" | "Name mismatch"; className: string } | { kind: "note"; text: string };

/**
 * Presentation-only helper for AgentIdentityCard: shows a verification badge only when an on-chain
 * policy comparison exists; otherwise returns a neutral note instead of a misleading "Not verified" badge.
 */
export function identityCardVerificationDisplay(input: {
  verificationStatus?: AgentIdentityStatus | null;
  hasWallet: boolean;
  hasPolicy: boolean;
}): IdentityCardVerificationDisplay {
  if (input.verificationStatus) {
    const badge = verificationBadgeInfo(input.verificationStatus);
    return { kind: "badge", ...badge };
  }
  if (!input.hasWallet) {
    return { kind: "note", text: "Connect a wallet to verify" };
  }
  if (!input.hasPolicy) {
    return { kind: "note", text: "Set a policy to verify" };
  }
  return { kind: "note", text: "Checking policy match…" };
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

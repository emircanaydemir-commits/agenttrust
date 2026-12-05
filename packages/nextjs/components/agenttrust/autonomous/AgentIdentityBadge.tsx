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
 * Presentation-only helper for AgentIdentityCard (T50): shows a verification badge only when an on-chain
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

export type AgentBadgePresentation =
  | { kind: "browser-agent"; label: "Browser agent · no ENS name" }
  | { kind: "ens"; name: string; status: AgentIdentityStatus }
  | { kind: "address-only" };

/**
 * Presentation-only rule (T52 #4): when the policy agent is this browser's local agent and the
 * configured demo ENS name does not resolve to it, show a neutral "Browser agent · no ENS name"
 * label instead of displaying the demo ENS name with a yellow "Name mismatch" badge.
 * For any other non-matching address, keep the existing "Name mismatch" warning unchanged.
 */
export function resolveAgentBadgePresentation(input: {
  agent: Address;
  identity: ReverseVerifiedIdentity | null;
  browserAgentAddress?: Address | null;
}): AgentBadgePresentation {
  const isBrowserAgent =
    Boolean(input.browserAgentAddress) && input.agent.toLowerCase() === input.browserAgentAddress!.toLowerCase();

  if (isBrowserAgent && (!input.identity || input.identity.status === "mismatch")) {
    return { kind: "browser-agent", label: "Browser agent · no ENS name" };
  }
  if (input.identity) {
    return { kind: "ens", name: input.identity.name, status: input.identity.status };
  }
  return { kind: "address-only" };
}

/**
 * Displays an on-chain agent address alongside its reverse-resolved Sepolia ENS name and
 * forward-verification badge when a reverse record exists. Shows a neutral browser-agent label
 * when the policy points to this browser's local agent, or only the address when no name exists.
 */
export function AgentIdentityBadge({
  agent,
  identity,
  browserAgentAddress,
}: {
  agent: Address;
  identity: ReverseVerifiedIdentity | null;
  browserAgentAddress?: Address | null;
}) {
  const display = resolveAgentBadgePresentation({ agent, identity, browserAgentAddress });

  return (
    <div className="flex flex-col gap-1">
      {display.kind === "browser-agent" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-sm badge-ghost rounded-full">{display.label}</span>
        </div>
      )}
      {display.kind === "ens" && (
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={sepoliaEnsAppUrl(display.name)}
            target="_blank"
            rel="noopener noreferrer"
            className="link font-medium"
          >
            {display.name}
          </a>
          <span className={`badge badge-sm rounded-full ${verificationBadgeInfo(display.status).className}`}>
            {verificationBadgeInfo(display.status).label}
          </span>
        </div>
      )}
      <span className="break-all font-mono text-xs">{agent}</span>
    </div>
  );
}

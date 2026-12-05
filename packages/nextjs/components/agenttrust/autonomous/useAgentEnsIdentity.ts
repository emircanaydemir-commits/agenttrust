"use client";

import { useEffect, useState } from "react";
import { type Address, zeroAddress } from "viem";
import { useSepoliaEnsClient } from "~~/components/agenttrust/autonomous/useSepoliaEnsClient";
import {
  type AgentProfile,
  type ReverseVerifiedIdentity,
  normalizeEnsName,
  readAgentProfile,
  resolveAgentIdentityForDisplay,
} from "~~/lib/ens/agent-identity";

export const AGENT_ENS_CONFIG_URL = "/api/autonomous/agent-ens";

/** Reads the optional server-configured `RUNNER_AGENT_ENS` name (never hardcoded). */
export function useConfiguredAgentEns(): string | null {
  const [ensName, setEnsName] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    void fetch(AGENT_ENS_CONFIG_URL, { cache: "no-store", signal: controller.signal })
      .then(res => (res.ok ? res.json() : null))
      .then((body: unknown) => {
        if (cancelled || !body || typeof body !== "object") return;
        const raw = (body as Record<string, unknown>).ensName;
        setEnsName(typeof raw === "string" ? normalizeEnsName(raw) : null);
      })
      .catch(() => {
        // Ignore abort/network errors; UI continues cleanly without a configured ENS name.
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  return ensName;
}

/**
 * Verifies an on-chain policy agent address against a candidate ENS name (user-typed or
 * `RUNNER_AGENT_ENS`) via forward resolution on Sepolia. Falls back to reverse lookup only
 * when no candidate name is provided.
 */
export function useVerifiedAgentIdentity(
  agent: Address | undefined,
  candidateEnsName?: string | null,
): {
  identity: ReverseVerifiedIdentity | null;
  isLoading: boolean;
} {
  const client = useSepoliaEnsClient();
  const normalizedCandidate = candidateEnsName ? normalizeEnsName(candidateEnsName) : null;
  const key = agent && agent !== zeroAddress ? `${agent.toLowerCase()}:${normalizedCandidate ?? ""}` : null;

  const [state, setState] = useState<{
    key: string | null;
    identity: ReverseVerifiedIdentity | null;
    isLoading: boolean;
  }>({ key: null, identity: null, isLoading: false });

  useEffect(() => {
    if (!key || !agent || agent === zeroAddress) {
      setState({ key: null, identity: null, isLoading: false });
      return;
    }

    let cancelled = false;
    setState(prev => ({
      key,
      identity: prev.key === key ? prev.identity : null,
      isLoading: true,
    }));

    void resolveAgentIdentityForDisplay(client, agent, normalizedCandidate).then(result => {
      if (!cancelled) {
        setState({ key, identity: result, isLoading: false });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [agent, client, key, normalizedCandidate]);

  if (!key || state.key !== key) {
    return { identity: null, isLoading: Boolean(key) };
  }
  return { identity: state.identity, isLoading: state.isLoading };
}

/** Reads ENSIP-26 profile text records (`agent-context`, `agent-endpoint[web]`, `agenttrust.status`). */
export function useAgentProfile(ensName: string | null | undefined): {
  profile: AgentProfile | null;
  isLoading: boolean;
} {
  const client = useSepoliaEnsClient();
  const [state, setState] = useState<{
    name: string | null;
    profile: AgentProfile | null;
    isLoading: boolean;
  }>({ name: null, profile: null, isLoading: false });

  useEffect(() => {
    const target = ensName?.trim() || null;
    if (!target) {
      setState({ name: null, profile: null, isLoading: false });
      return;
    }

    let cancelled = false;
    setState(prev => ({
      name: target,
      profile: prev.name === target ? prev.profile : null,
      isLoading: true,
    }));

    void readAgentProfile(client, target).then(result => {
      if (!cancelled) {
        setState({ name: target, profile: result, isLoading: false });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [ensName, client]);

  const target = ensName?.trim() || null;
  if (!target || state.name !== target) {
    return { profile: null, isLoading: Boolean(target) };
  }
  return { profile: state.profile, isLoading: state.isLoading };
}

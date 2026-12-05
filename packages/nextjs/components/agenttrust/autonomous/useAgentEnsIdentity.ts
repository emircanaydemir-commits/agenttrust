"use client";

import { useEffect, useState } from "react";
import { type Address, zeroAddress } from "viem";
import { useSepoliaEnsClient } from "~~/components/agenttrust/autonomous/useSepoliaEnsClient";
import {
  type AgentProfile,
  type ReverseVerifiedIdentity,
  readAgentProfile,
  resolveReverseVerifiedIdentity,
} from "~~/lib/ens/agent-identity";

/** Reverse-resolves an agent address on Sepolia and forward-verifies the name. */
export function useReverseAgentIdentity(agent: Address | undefined): {
  identity: ReverseVerifiedIdentity | null;
  isLoading: boolean;
} {
  const client = useSepoliaEnsClient();
  const [state, setState] = useState<{
    agent: Address | undefined;
    identity: ReverseVerifiedIdentity | null;
    isLoading: boolean;
  }>({ agent: undefined, identity: null, isLoading: false });

  useEffect(() => {
    if (!agent || agent === zeroAddress) {
      setState({ agent: undefined, identity: null, isLoading: false });
      return;
    }

    let cancelled = false;
    setState(prev => ({
      agent,
      identity: prev.agent === agent ? prev.identity : null,
      isLoading: true,
    }));

    void resolveReverseVerifiedIdentity(client, agent).then(result => {
      if (!cancelled) {
        setState({ agent, identity: result, isLoading: false });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [agent, client]);

  if (!agent || agent === zeroAddress || state.agent !== agent) {
    return { identity: null, isLoading: Boolean(agent && agent !== zeroAddress) };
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

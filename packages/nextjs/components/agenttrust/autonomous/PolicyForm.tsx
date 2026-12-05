"use client";

import { type SubmitEvent, useEffect, useRef, useState } from "react";
import { type Address } from "viem";
import {
  type PolicyFieldName,
  cleanAgentInput,
  validatePolicyFields,
} from "~~/components/agenttrust/autonomous/policy-validation";
import { useSepoliaEnsClient } from "~~/components/agenttrust/autonomous/useSepoliaEnsClient";
import {
  type ResolvedAgentInput,
  isEnsName,
  normalizeEnsName,
  resolveAgentInput,
  shortAddress,
} from "~~/lib/ens/agent-identity";

export type PolicyDraft = {
  budget: bigint;
  agentEnsName?: string | null;
  policy: {
    agent: Address;
    validUntil: bigint;
    maxAmountPerTrade: bigint;
    dailyLimit: bigint;
    maxUsdcPerEthX6: bigint;
    maxSlippageBps: number;
  };
};

const numericFields = [
  {
    name: "validUntil" as const,
    label: "Expires (local time)",
    help: "After this time the agent can no longer trade.",
    type: "datetime-local" as const,
  },
  {
    name: "budget" as const,
    label: "Total USDC allowance",
    help: "The most USDC the vault may ever take from your wallet for this policy.",
    placeholder: "100",
    type: "text" as const,
  },
  {
    name: "maxTrade" as const,
    label: "Per-trade limit (USDC)",
    help: "The most USDC the agent may spend in one trade.",
    placeholder: "10",
    type: "text" as const,
  },
  {
    name: "daily" as const,
    label: "Daily limit (USDC)",
    help: "The most USDC the agent may spend in one day.",
    placeholder: "25",
    type: "text" as const,
  },
  {
    name: "price" as const,
    label: "Maximum price (USDC/ETH)",
    help: "The agent never buys ETH above this price.",
    placeholder: "50000",
    type: "text" as const,
  },
  {
    name: "slippage" as const,
    label: "Maximum slippage (%)",
    help: "How far the final price may move while a trade is processed.",
    placeholder: "0.5",
    type: "text" as const,
  },
] as const;

type LiveResolution =
  | { state: "idle" }
  | { state: "resolving"; name: string }
  | { state: "resolved"; result: ResolvedAgentInput }
  | { state: "error"; message: string };

export function PolicyForm({
  busy,
  disabled,
  canSet,
  statusMessage,
  onApprove,
  onSet,
  onEdit,
  onError,
  onResolvedEnsName,
}: {
  busy: boolean;
  disabled: boolean;
  canSet: boolean;
  statusMessage?: { text: string; error: boolean } | null;
  onApprove: (draft: PolicyDraft) => void;
  onSet: () => void;
  onEdit: () => void;
  onError: (message: string) => void;
  onResolvedEnsName?: (ensName: string | null) => void;
}) {
  const sepoliaClient = useSepoliaEnsClient();
  const [agentInput, setAgentInput] = useState("");
  const [liveResolution, setLiveResolution] = useState<LiveResolution>({ state: "idle" });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [invalidFields, setInvalidFields] = useState<readonly PolicyFieldName[]>([]);
  const seqRef = useRef(0);

  useEffect(() => {
    if (!agentInput.trim()) {
      setLiveResolution({ state: "idle" });
      onResolvedEnsName?.(null);
      return;
    }
    const cleaned = cleanAgentInput(agentInput);
    if (!cleaned.ok) {
      setLiveResolution({ state: "error", message: cleaned.message });
      onResolvedEnsName?.(null);
      return;
    }
    if (!isEnsName(cleaned.value)) {
      setLiveResolution({ state: "idle" });
      onResolvedEnsName?.(null);
      return;
    }
    const normalized = normalizeEnsName(cleaned.value);
    if (!normalized) {
      setLiveResolution({ state: "idle" });
      onResolvedEnsName?.(null);
      return;
    }
    const seq = ++seqRef.current;
    setLiveResolution({ state: "resolving", name: normalized });
    const timer = setTimeout(() => {
      void resolveAgentInput(sepoliaClient, cleaned.value)
        .then(result => {
          if (seqRef.current !== seq) return;
          setLiveResolution({ state: "resolved", result });
          onResolvedEnsName?.(result.ensName);
        })
        .catch(err => {
          if (seqRef.current !== seq) return;
          setLiveResolution({
            state: "error",
            message: err instanceof Error ? err.message : "Could not resolve this ENS name on Sepolia.",
          });
          onResolvedEnsName?.(null);
        });
    }, 350);
    return () => clearTimeout(timer);
  }, [agentInput, onResolvedEnsName, sepoliaClient]);

  function clearFormErrors() {
    setFormError(null);
    setInvalidFields([]);
    onEdit();
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? "").trim();

    setFormError(null);
    setInvalidFields([]);
    const cleanedAgent = cleanAgentInput(String(data.get("agent") ?? ""));
    if (!cleanedAgent.ok) {
      setInvalidFields(["agent"]);
      setFormError(cleanedAgent.message);
      onError(cleanedAgent.message);
      return;
    }
    const rawAgent = cleanedAgent.value;
    if (agentInput !== rawAgent) setAgentInput(rawAgent);
    setSubmitting(true);
    try {
      let resolved: ResolvedAgentInput;
      try {
        resolved =
          liveResolution.state === "resolved" &&
          liveResolution.result.ensName &&
          normalizeEnsName(rawAgent) === liveResolution.result.ensName
            ? liveResolution.result
            : await resolveAgentInput(sepoliaClient, rawAgent);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Enter a valid agent address or ENS name.";
        setInvalidFields(["agent"]);
        setFormError(msg);
        onError(msg);
        return;
      }

      if (resolved.ensName) {
        setLiveResolution({ state: "resolved", result: resolved });
        onResolvedEnsName?.(resolved.ensName);
      }

      const validation = validatePolicyFields(
        {
          validUntil: read("validUntil"),
          budget: read("budget"),
          maxTrade: read("maxTrade"),
          daily: read("daily"),
          price: read("price"),
          slippage: read("slippage"),
        },
        Math.floor(Date.now() / 1000),
      );
      if (!validation.ok) {
        setInvalidFields(validation.invalidFields);
        setFormError(validation.message);
        onError(validation.message);
        return;
      }

      onApprove({
        budget: validation.values.budget,
        agentEnsName: resolved.ensName,
        policy: {
          agent: resolved.address,
          validUntil: validation.values.validUntil,
          maxAmountPerTrade: validation.values.maxAmountPerTrade,
          dailyLimit: validation.values.dailyLimit,
          maxUsdcPerEthX6: validation.values.maxUsdcPerEthX6,
          maxSlippageBps: validation.values.maxSlippageBps,
        },
      });
    } finally {
      setSubmitting(false);
    }
  }

  const invalidSet = new Set<PolicyFieldName>(invalidFields);
  const inlineMessage = formError ? { text: formError, error: true } : (statusMessage ?? null);

  return (
    <form onSubmit={e => void submit(e)} onChange={clearFormErrors} className="card border border-base-300 bg-base-100">
      <fieldset disabled={disabled || busy || submitting} className="card-body gap-4">
        <legend className="px-2 font-semibold">Agent policy</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-medium">Agent wallet address or ENS name</span>
            <span className="text-xs text-base-content/70">
              Address or Sepolia ENS name of the wallet allowed to submit trades.
            </span>
            <input
              required
              name="agent"
              type="text"
              value={agentInput}
              onChange={e => setAgentInput(e.target.value)}
              onBlur={() => {
                const trimmed = agentInput.trim();
                if (trimmed !== agentInput) setAgentInput(trimmed);
              }}
              placeholder="0x… or agent.xxx.eth"
              maxLength={255}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={invalidSet.has("agent") || liveResolution.state === "error" || undefined}
              className={`input input-bordered w-full ${
                invalidSet.has("agent") || liveResolution.state === "error" ? "input-error" : ""
              }`}
            />
            {liveResolution.state === "resolving" && (
              <span className="text-xs text-base-content/60">Resolving {liveResolution.name} on Sepolia…</span>
            )}
            {liveResolution.state === "resolved" && liveResolution.result.ensName && (
              <span role="status" className="font-mono text-xs text-success">
                {liveResolution.result.ensName} → {shortAddress(liveResolution.result.address)}
              </span>
            )}
            {liveResolution.state === "error" && (
              <span role="alert" className="text-xs text-error">
                {liveResolution.message}
              </span>
            )}
          </label>
          {numericFields.map(field => {
            const invalid = invalidSet.has(field.name);
            return (
              <label key={field.name} className="flex flex-col gap-1">
                <span className="text-sm font-medium">{field.label}</span>
                <span className="text-xs text-base-content/70">{field.help}</span>
                <input
                  required
                  name={field.name}
                  type={field.type}
                  placeholder={"placeholder" in field ? field.placeholder : undefined}
                  inputMode={field.type === "text" ? "decimal" : undefined}
                  maxLength={32}
                  aria-invalid={invalid || undefined}
                  className={`input input-bordered w-full ${invalid ? "input-error" : ""}`}
                />
              </label>
            );
          })}
        </div>

        {inlineMessage && (
          <p
            role={inlineMessage.error ? "alert" : "status"}
            className={`alert m-0 py-2 text-sm ${inlineMessage.error ? "alert-error" : "alert-info"}`}
          >
            {inlineMessage.text}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button className="btn btn-outline" type="submit" disabled={canSet || liveResolution.state === "resolving"}>
            1. Approve USDC
          </button>
          <button className="btn btn-primary" type="button" disabled={!canSet} onClick={onSet}>
            2. Set agent policy
          </button>
        </div>
      </fieldset>
    </form>
  );
}

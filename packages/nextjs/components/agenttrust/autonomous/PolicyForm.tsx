"use client";

import { type SubmitEvent, useEffect, useRef, useState } from "react";
import { type Address } from "viem";
import { AdjustmentsHorizontalIcon, InformationCircleIcon } from "@heroicons/react/24/outline";
import {
  POLICY_FIELD_PLACEHOLDERS,
  type PolicyFieldName,
  type PolicyFormValues,
  approveButtonHint,
  cleanAgentInput,
  defaultPolicyFormValues,
  policyFormControlState,
  policyFormLockNotice,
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

interface PolicyFieldSpec {
  name: Exclude<PolicyFieldName, "agent">;
  label: string;
  help: string;
  type: "text" | "datetime-local";
  placeholder?: string;
  unit?: "USDC" | "USDC/ETH" | "%";
  unitPadClass?: string;
}

const orderedFields: readonly PolicyFieldSpec[] = [
  {
    name: "budget",
    label: "Total USDC allowance",
    help: "The most USDC the vault may ever take from your wallet for this policy.",
    placeholder: POLICY_FIELD_PLACEHOLDERS.budget,
    type: "text",
    unit: "USDC",
    unitPadClass: "pr-16",
  },
  {
    name: "maxTrade",
    label: "Per-trade limit",
    help: "The most USDC the agent may spend in one trade.",
    placeholder: POLICY_FIELD_PLACEHOLDERS.maxTrade,
    type: "text",
    unit: "USDC",
    unitPadClass: "pr-16",
  },
  {
    name: "daily",
    label: "Daily limit",
    help: "The most USDC the agent may spend in one day.",
    placeholder: POLICY_FIELD_PLACEHOLDERS.daily,
    type: "text",
    unit: "USDC",
    unitPadClass: "pr-16",
  },
  {
    name: "price",
    label: "Maximum price",
    help: "The agent never buys ETH above this price.",
    placeholder: POLICY_FIELD_PLACEHOLDERS.price,
    type: "text",
    unit: "USDC/ETH",
    unitPadClass: "pr-24",
  },
  {
    name: "slippage",
    label: "Maximum slippage",
    help: "How far the final price may move while a trade is processed.",
    placeholder: POLICY_FIELD_PLACEHOLDERS.slippage,
    type: "text",
    unit: "%",
    unitPadClass: "pr-10",
  },
  {
    name: "validUntil",
    label: "Expires",
    help: "After this time the agent can no longer trade.",
    type: "datetime-local",
  },
];

type LiveResolution =
  | { state: "idle" }
  | { state: "resolving"; name: string }
  | { state: "resolved"; result: ResolvedAgentInput }
  | { state: "error"; message: string };

export function PolicyForm({
  busy,
  disabled,
  policyActive = false,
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
  policyActive?: boolean;
  canSet: boolean;
  statusMessage?: { text: string; error: boolean } | null;
  onApprove: (draft: PolicyDraft) => void;
  onSet: () => void;
  onEdit: () => void;
  onError: (message: string) => void;
  onResolvedEnsName?: (ensName: string | null) => void;
}) {
  const sepoliaClient = useSepoliaEnsClient();
  const [values, setValues] = useState<PolicyFormValues>(defaultPolicyFormValues);
  const [liveResolution, setLiveResolution] = useState<LiveResolution>({ state: "idle" });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [invalidFields, setInvalidFields] = useState<readonly PolicyFieldName[]>([]);
  const seqRef = useRef(0);

  useEffect(() => {
    if (!values.agent.trim()) {
      setLiveResolution({ state: "idle" });
      onResolvedEnsName?.(null);
      return;
    }
    const cleaned = cleanAgentInput(values.agent);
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
  }, [values.agent, onResolvedEnsName, sepoliaClient]);

  function clearFormErrors() {
    setFormError(null);
    setInvalidFields([]);
    onEdit();
  }

  const controls = policyFormControlState({ canSet, busy: busy || submitting, disabled });

  function updateField<K extends keyof PolicyFormValues>(name: K, value: PolicyFormValues[K]) {
    if (controls.inputsLocked) return;
    setValues(prev => ({ ...prev, [name]: value }));
    clearFormErrors();
  }

  function handleReset() {
    if (controls.resetDisabled) return;
    seqRef.current += 1;
    setValues(defaultPolicyFormValues());
    setLiveResolution({ state: "idle" });
    onResolvedEnsName?.(null);
    clearFormErrors();
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setFormError(null);
    setInvalidFields([]);
    const cleanedAgent = cleanAgentInput(values.agent);
    if (!cleanedAgent.ok) {
      setInvalidFields(["agent"]);
      setFormError(cleanedAgent.message);
      onError(cleanedAgent.message);
      return;
    }
    const rawAgent = cleanedAgent.value;
    if (values.agent !== rawAgent) {
      setValues(prev => ({ ...prev, agent: rawAgent }));
    }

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
          validUntil: values.validUntil.trim(),
          budget: values.budget.trim(),
          maxTrade: values.maxTrade.trim(),
          daily: values.daily.trim(),
          price: values.price.trim(),
          slippage: values.slippage.trim(),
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
  const lockNotice = policyFormLockNotice(policyActive);
  const approveHint = approveButtonHint({
    policyActive,
    canSet,
    busy: busy || submitting,
    resolvingEns: liveResolution.state === "resolving",
    ensError: liveResolution.state === "error" ? liveResolution.message : null,
    values,
  });
  const agentHelp = "Address or Sepolia ENS name of the wallet allowed to submit trades.";

  return (
    <form
      onSubmit={e => void submit(e)}
      aria-label="Define your policy"
      className="card border border-base-300 bg-base-100 shadow-sm"
    >
      {lockNotice && (
        <div
          role="status"
          className="alert alert-info m-5 mb-0 flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm sm:m-6 sm:mb-0"
        >
          <span>{lockNotice}</span>
          <a href="#revoke-agent-policy" className="link font-semibold">
            Go to Revoke
          </a>
        </div>
      )}
      <fieldset disabled={disabled || busy || submitting} className="card-body gap-5 p-5 sm:p-6">
        <div className="flex items-start gap-3 border-b border-base-300 pb-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <AdjustmentsHorizontalIcon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="m-0 text-lg font-semibold">Define your policy</h2>
            <p className="m-0 mt-0.5 text-xs text-base-content/70">
              TradeVault enforces these limits onchain. Enabling a policy takes two separate wallet transactions.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {/* 1. Agent address or ENS name */}
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-12 sm:items-start sm:gap-4">
            <label htmlFor="policy-agent" className="flex items-center gap-1.5 pt-1 text-sm font-medium sm:col-span-5">
              <span>Agent address or ENS name</span>
              <span title={agentHelp} className="inline-flex text-base-content/50">
                <InformationCircleIcon className="h-4 w-4" aria-hidden="true" />
              </span>
            </label>
            <div className="flex flex-col gap-1 sm:col-span-7">
              <input
                id="policy-agent"
                required
                name="agent"
                type="text"
                value={values.agent}
                disabled={controls.inputsLocked}
                readOnly={canSet}
                onChange={e => updateField("agent", e.target.value)}
                onBlur={() => {
                  if (controls.inputsLocked) return;
                  const trimmed = values.agent.trim();
                  if (trimmed !== values.agent) updateField("agent", trimmed);
                }}
                placeholder={POLICY_FIELD_PLACEHOLDERS.agent}
                maxLength={255}
                autoComplete="off"
                spellCheck={false}
                aria-invalid={invalidSet.has("agent") || liveResolution.state === "error" || undefined}
                className={`input input-bordered w-full ${
                  invalidSet.has("agent") || liveResolution.state === "error" ? "input-error" : ""
                }`}
              />
              <span className="text-xs text-base-content/70">{agentHelp}</span>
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
            </div>
          </div>

          {/* 2–7. Ordered numeric & expiry fields */}
          {orderedFields.map(field => {
            const invalid = invalidSet.has(field.name);
            const inputId = `policy-${field.name}`;
            return (
              <div key={field.name} className="grid grid-cols-1 gap-1.5 sm:grid-cols-12 sm:items-start sm:gap-4">
                <label htmlFor={inputId} className="flex items-center gap-1.5 pt-1 text-sm font-medium sm:col-span-5">
                  <span>{field.label}</span>
                  <span title={field.help} className="inline-flex text-base-content/50">
                    <InformationCircleIcon className="h-4 w-4" aria-hidden="true" />
                  </span>
                </label>
                <div className="flex flex-col gap-1 sm:col-span-7">
                  <div className="relative">
                    <input
                      id={inputId}
                      required
                      name={field.name}
                      type={field.type}
                      value={values[field.name]}
                      disabled={controls.inputsLocked}
                      readOnly={canSet}
                      onChange={e => updateField(field.name, e.target.value)}
                      placeholder={field.placeholder}
                      inputMode={field.type === "text" ? "decimal" : undefined}
                      maxLength={32}
                      aria-invalid={invalid || undefined}
                      className={`input input-bordered w-full tabular-nums ${field.unitPadClass ?? ""} ${
                        invalid ? "input-error" : ""
                      }`}
                    />
                    {field.unit && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs font-medium text-base-content/60"
                      >
                        {field.unit}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-base-content/70">{field.help}</span>
                </div>
              </div>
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

        <div className="flex flex-col gap-2 border-t border-base-300 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              className="btn btn-ghost border border-base-300"
              type="button"
              disabled={controls.resetDisabled}
              onClick={handleReset}
            >
              Reset
            </button>
            <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
              <button
                className={`btn flex-1 sm:min-w-44 sm:flex-none ${canSet ? "btn-outline" : "btn-primary"}`}
                type="submit"
                disabled={canSet || Boolean(approveHint)}
              >
                1. Approve USDC
              </button>
              <button
                className={`btn flex-1 sm:min-w-44 sm:flex-none ${canSet ? "btn-primary" : "btn-outline"}`}
                type="button"
                disabled={!controls.canSubmitSetPolicy}
                onClick={onSet}
              >
                2. Set agent policy
              </button>
            </div>
          </div>
          {approveHint && (
            <p role="status" className="m-0 text-right text-xs font-medium text-base-content/75">
              {approveHint}
            </p>
          )}
          <p className="m-0 text-right text-xs text-base-content/60">
            Step 1 approves your USDC budget; Step 2 signs the on-chain agent policy (two separate transactions).
          </p>
        </div>
      </fieldset>
    </form>
  );
}

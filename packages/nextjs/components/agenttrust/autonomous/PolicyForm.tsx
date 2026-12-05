"use client";

import { type SubmitEvent, useEffect, useRef, useState } from "react";
import { type Address, parseUnits } from "viem";
import { useSepoliaEnsClient } from "~~/components/agenttrust/autonomous/useSepoliaEnsClient";
import { MAX_AMOUNT_IN_USDC6, MAX_SLIPPAGE_BPS, PRICE_X6_DECIMALS, USDC_DECIMALS } from "~~/lib/constants";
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
    name: "validUntil",
    label: "Expires (local time)",
    help: "After this time the agent can no longer trade.",
    type: "datetime-local",
  },
  {
    name: "budget",
    label: "Total USDC allowance",
    help: "The most USDC the vault may ever take from your wallet for this policy.",
    placeholder: "100",
    type: "text",
  },
  {
    name: "maxTrade",
    label: "Per-trade limit (USDC)",
    help: "The most USDC the agent may spend in one trade.",
    placeholder: "10",
    type: "text",
  },
  {
    name: "daily",
    label: "Daily limit (USDC)",
    help: "The most USDC the agent may spend in one day.",
    placeholder: "25",
    type: "text",
  },
  {
    name: "price",
    label: "Maximum price (USDC/ETH)",
    help: "The agent never buys ETH above this price.",
    placeholder: "50000",
    type: "text",
  },
  {
    name: "slippage",
    label: "Maximum slippage (%)",
    help: "How far the final price may move while a trade is processed.",
    placeholder: "0.5",
    type: "text",
  },
] as const;

function decimal(value: string, precision: number, name: string) {
  if (!/^\d+(?:\.\d+)?$/.test(value) || (value.split(".")[1]?.length ?? 0) > precision) {
    throw new Error(`${name} must be a decimal with at most ${precision} fractional digits.`);
  }
  return parseUnits(value, precision);
}

type LiveResolution =
  | { state: "idle" }
  | { state: "resolving"; name: string }
  | { state: "resolved"; result: ResolvedAgentInput }
  | { state: "error"; message: string };

export function PolicyForm({
  busy,
  disabled,
  canSet,
  onApprove,
  onSet,
  onEdit,
  onError,
  onResolvedEnsName,
}: {
  busy: boolean;
  disabled: boolean;
  canSet: boolean;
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
  const seqRef = useRef(0);

  useEffect(() => {
    const trimmed = agentInput.trim();
    if (!isEnsName(trimmed)) {
      setLiveResolution({ state: "idle" });
      onResolvedEnsName?.(null);
      return;
    }

    const normalized = normalizeEnsName(trimmed);
    if (!normalized) {
      setLiveResolution({ state: "idle" });
      onResolvedEnsName?.(null);
      return;
    }

    const seq = ++seqRef.current;
    setLiveResolution({ state: "resolving", name: normalized });
    const timer = setTimeout(() => {
      void resolveAgentInput(sepoliaClient, trimmed)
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

    return () => {
      clearTimeout(timer);
    };
  }, [agentInput, onResolvedEnsName, sepoliaClient]);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? "").trim();

    setSubmitting(true);
    try {
      const rawAgent = read("agent");
      const resolved =
        liveResolution.state === "resolved" &&
        liveResolution.result.ensName &&
        normalizeEnsName(rawAgent) === liveResolution.result.ensName
          ? liveResolution.result
          : await resolveAgentInput(sepoliaClient, rawAgent);

      if (resolved.ensName) {
        setLiveResolution({ state: "resolved", result: resolved });
        onResolvedEnsName?.(resolved.ensName);
      }

      const expiry = Math.floor(new Date(read("validUntil")).getTime() / 1000);
      if (!Number.isSafeInteger(expiry) || expiry <= Date.now() / 1000) throw new Error("Choose a future expiry.");
      const budget = decimal(read("budget"), USDC_DECIMALS, "Total allowance");
      const maxAmountPerTrade = decimal(read("maxTrade"), USDC_DECIMALS, "Per-trade limit");
      const dailyLimit = decimal(read("daily"), USDC_DECIMALS, "Daily limit");
      const maxUsdcPerEthX6 = decimal(read("price"), PRICE_X6_DECIMALS, "Maximum price");
      const maxSlippageBps = decimal(read("slippage"), 2, "Slippage");
      if (maxAmountPerTrade <= 0n || maxAmountPerTrade > MAX_AMOUNT_IN_USDC6) {
        throw new Error("The per-trade limit must be above zero and at most 1,000 USDC.");
      }
      if (dailyLimit < maxAmountPerTrade || budget < dailyLimit) {
        throw new Error("The total allowance must cover the daily limit, which must cover one trade.");
      }
      if (maxUsdcPerEthX6 === 0n || maxSlippageBps > BigInt(MAX_SLIPPAGE_BPS)) {
        throw new Error("Enter a positive price limit and slippage between 0% and 5%.");
      }
      onApprove({
        budget,
        agentEnsName: resolved.ensName,
        policy: {
          // Always pass the resolved 0x address to TradeVault, never the ENS name string.
          agent: resolved.address,
          validUntil: BigInt(expiry),
          maxAmountPerTrade,
          dailyLimit,
          maxUsdcPerEthX6,
          maxSlippageBps: Number(maxSlippageBps),
        },
      });
    } catch (error) {
      onError(error instanceof Error ? error.message : "Check the policy fields.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={e => void submit(e)} onChange={onEdit} className="card border border-base-300 bg-base-100">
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
              placeholder="0x… or agent.xxx.eth"
              maxLength={255}
              autoComplete="off"
              spellCheck={false}
              className="input input-bordered w-full"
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
          {numericFields.map(field => (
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
                className="input input-bordered w-full"
              />
            </label>
          ))}
        </div>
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

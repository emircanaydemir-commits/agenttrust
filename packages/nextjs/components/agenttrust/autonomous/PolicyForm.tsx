"use client";

import { type SubmitEvent } from "react";
import { type Address, getAddress, isAddress, parseUnits, zeroAddress } from "viem";
import { MAX_AMOUNT_IN_USDC6, MAX_SLIPPAGE_BPS, PRICE_X6_DECIMALS, USDC_DECIMALS } from "~~/lib/constants";

export type PolicyDraft = {
  budget: bigint;
  policy: {
    agent: Address;
    validUntil: bigint;
    maxAmountPerTrade: bigint;
    dailyLimit: bigint;
    maxUsdcPerEthX6: bigint;
    maxSlippageBps: number;
  };
};

const fields = [
  { name: "agent", label: "Agent wallet address", placeholder: "0x…", type: "text" },
  { name: "validUntil", label: "Expires (local time)", type: "datetime-local" },
  { name: "budget", label: "Total USDC allowance", placeholder: "100", type: "text" },
  { name: "maxTrade", label: "Per-trade limit (USDC)", placeholder: "10", type: "text" },
  { name: "daily", label: "Daily limit (USDC)", placeholder: "25", type: "text" },
  { name: "price", label: "Maximum price (USDC/ETH)", placeholder: "50000", type: "text" },
  { name: "slippage", label: "Maximum slippage (%)", placeholder: "0.5", type: "text" },
] as const;

function decimal(value: string, precision: number, name: string) {
  if (!/^\d+(?:\.\d+)?$/.test(value) || (value.split(".")[1]?.length ?? 0) > precision) {
    throw new Error(`${name} must be a decimal with at most ${precision} fractional digits.`);
  }
  return parseUnits(value, precision);
}

export function PolicyForm({
  busy,
  disabled,
  canSet,
  onApprove,
  onSet,
  onEdit,
  onError,
}: {
  busy: boolean;
  disabled: boolean;
  canSet: boolean;
  onApprove: (draft: PolicyDraft) => void;
  onSet: () => void;
  onEdit: () => void;
  onError: (message: string) => void;
}) {
  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const read = (name: string) => String(data.get(name) ?? "").trim();
    try {
      const agent = read("agent");
      if (!isAddress(agent) || getAddress(agent) === zeroAddress) throw new Error("Enter a valid agent address.");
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
        policy: {
          agent: getAddress(agent),
          validUntil: BigInt(expiry),
          maxAmountPerTrade,
          dailyLimit,
          maxUsdcPerEthX6,
          maxSlippageBps: Number(maxSlippageBps),
        },
      });
    } catch (error) {
      onError(error instanceof Error ? error.message : "Check the policy fields.");
    }
  }

  return (
    <form onSubmit={submit} onChange={onEdit} className="card border border-base-300 bg-base-100">
      <fieldset disabled={disabled || busy} className="card-body gap-4">
        <legend className="px-2 font-semibold">Agent policy</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map(field => (
            <label key={field.name} className="flex flex-col gap-1">
              <span className="text-sm font-medium">{field.label}</span>
              <input
                required
                name={field.name}
                type={field.type}
                placeholder={"placeholder" in field ? field.placeholder : undefined}
                inputMode={field.type === "text" && field.name !== "agent" ? "decimal" : undefined}
                maxLength={field.name === "agent" ? 42 : 32}
                className="input input-bordered w-full"
              />
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-outline" type="submit" disabled={canSet}>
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

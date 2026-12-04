import { SubmitEvent, useState } from "react";
import { formatUnits, parseUnits } from "viem";
import { MAX_AMOUNT_IN_USDC6, MAX_SLIPPAGE_BPS, PRICE_X6_DECIMALS, USDC_DECIMALS } from "~~/lib/constants";
import type { UserConditions } from "~~/lib/types";

function readDecimal(value: FormDataEntryValue | null, decimals: number): bigint | null {
  const input = typeof value === "string" ? value.trim() : "";
  if (!/^(?:\d+|\d*\.\d+)$/.test(input) || (input.split(".")[1]?.length ?? 0) > decimals) return null;
  return parseUnits(input, decimals);
}

export function ConditionsForm({
  initial,
  onAnalyze,
  busy = false,
}: {
  initial: UserConditions;
  onAnalyze: (conditions: UserConditions) => void;
  busy?: boolean;
}) {
  const [error, setError] = useState("");

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const amount = readDecimal(data.get("amount"), USDC_DECIMALS);
    const price = readDecimal(data.get("price"), PRICE_X6_DECIMALS);
    const slippage = readDecimal(data.get("slippage"), 2);
    const riskProfile = data.get("risk");

    if (amount === null || amount <= 0n || amount > MAX_AMOUNT_IN_USDC6) {
      setError("Enter a USDC amount above zero and up to 1,000, with up to six decimal places.");
      return;
    }
    if (price === null || price <= 0n) {
      setError("Enter a positive maximum price with up to six decimal places.");
      return;
    }
    if (slippage === null || slippage > BigInt(MAX_SLIPPAGE_BPS)) {
      setError("Enter slippage from 0% to 5%, with up to two decimal places.");
      return;
    }
    if (riskProfile !== "low" && riskProfile !== "medium" && riskProfile !== "high") {
      setError("Select a risk profile.");
      return;
    }

    setError("");
    onAnalyze({
      amountInUsdc6: amount.toString(),
      maxUsdcPerEthX6: price.toString(),
      riskProfile,
      maxSlippageBps: Number(slippage),
    });
  }

  return (
    <form onSubmit={submit} className="card border border-base-300 bg-base-100">
      <div className="card-body gap-4 p-5">
        <h2 className="card-title">Trade conditions</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="form-control gap-1">
            <span className="text-sm font-medium">Amount (USDC)</span>
            <input
              className="input input-bordered w-full"
              name="amount"
              inputMode="decimal"
              maxLength={32}
              required
              defaultValue={formatUnits(BigInt(initial.amountInUsdc6), USDC_DECIMALS)}
            />
          </label>
          <label className="form-control gap-1">
            <span className="text-sm font-medium">Max price (USDC/ETH)</span>
            <input
              className="input input-bordered w-full"
              name="price"
              inputMode="decimal"
              maxLength={32}
              required
              defaultValue={formatUnits(BigInt(initial.maxUsdcPerEthX6), PRICE_X6_DECIMALS)}
            />
          </label>
          <label className="form-control gap-1">
            <span className="text-sm font-medium">Risk profile</span>
            <select className="select select-bordered w-full" name="risk" defaultValue={initial.riskProfile}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <label className="form-control gap-1">
            <span className="text-sm font-medium">Max slippage (%)</span>
            <input
              className="input input-bordered w-full"
              name="slippage"
              inputMode="decimal"
              maxLength={8}
              required
              defaultValue={formatUnits(BigInt(initial.maxSlippageBps), 2)}
            />
          </label>
        </div>
        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}
        <button className="btn btn-primary self-start" type="submit" disabled={busy}>
          {busy && <span className="loading loading-spinner loading-sm" aria-hidden="true" />}
          {busy ? "Analyzing…" : "Analyze"}
        </button>
      </div>
    </form>
  );
}

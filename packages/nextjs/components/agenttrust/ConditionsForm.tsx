import { SubmitEvent, useId, useState } from "react";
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
  const formId = useId();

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
    <form onSubmit={submit} className="card border border-base-300 bg-base-100 shadow-sm">
      <div className="card-body gap-4 p-5">
        <h2 className="card-title">
          Trade <span className="text-sm font-normal text-base-content/70">(Sepolia Testnet)</span>
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <div className="form-control gap-1">
            <label className="text-sm font-medium" htmlFor={`${formId}-amount`}>
              Amount (USDC)
            </label>
            <input
              id={`${formId}-amount`}
              aria-describedby={`${formId}-amount-help`}
              className="input input-bordered w-full"
              name="amount"
              inputMode="decimal"
              maxLength={32}
              required
              defaultValue={formatUnits(BigInt(initial.amountInUsdc6), USDC_DECIMALS)}
            />
            <p id={`${formId}-amount-help`} className="m-0 text-xs text-base-content/75">
              How much USDC you want to spend.
            </p>
          </div>
          <div className="form-control gap-1">
            <label className="text-sm font-medium" htmlFor={`${formId}-price`}>
              Max price (USDC/ETH)
            </label>
            <input
              id={`${formId}-price`}
              aria-describedby={`${formId}-price-help`}
              className="input input-bordered w-full"
              name="price"
              inputMode="decimal"
              maxLength={32}
              required
              defaultValue={formatUnits(BigInt(initial.maxUsdcPerEthX6), PRICE_X6_DECIMALS)}
            />
            <p id={`${formId}-price-help`} className="m-0 text-xs text-base-content/75">
              The most you would pay for 1 ETH. If Uniswap&apos;s price is higher, the Cost agent says no.
            </p>
          </div>
          <div className="form-control gap-1">
            <label className="text-sm font-medium" htmlFor={`${formId}-risk`}>
              Risk profile
            </label>
            <select
              id={`${formId}-risk`}
              aria-describedby={`${formId}-risk-help`}
              className="select select-bordered w-full"
              name="risk"
              defaultValue={initial.riskProfile}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
            <p id={`${formId}-risk-help`} className="m-0 text-xs text-base-content/75">
              How much price movement you accept.
            </p>
          </div>
          <div className="form-control gap-1">
            <label className="text-sm font-medium" htmlFor={`${formId}-slippage`}>
              Max slippage (%)
            </label>
            <input
              id={`${formId}-slippage`}
              aria-describedby={`${formId}-slippage-help`}
              className="input input-bordered w-full"
              name="slippage"
              inputMode="decimal"
              maxLength={8}
              required
              defaultValue={formatUnits(BigInt(initial.maxSlippageBps), 2)}
            />
            <p id={`${formId}-slippage-help`} className="m-0 text-xs text-base-content/75">
              How far the final price may move while your trade is processed.
            </p>
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm text-error">
            {error}
          </p>
        )}
        <button className="btn btn-primary w-full" type="submit" disabled={busy}>
          {busy && <span className="loading loading-spinner loading-sm" aria-hidden="true" />}
          {busy ? "Analyzing…" : "Analyze"}
        </button>
      </div>
    </form>
  );
}

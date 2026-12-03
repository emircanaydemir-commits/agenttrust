import { formatUnits } from "viem";
import { PRICE_X6_DECIMALS, USDC_DECIMALS, WETH_DECIMALS } from "~~/lib/constants";
import type { BuyParams, MinOuts } from "~~/lib/types";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "UTC",
});

export function ApprovalSummary({
  buyParams,
  minOuts,
  network,
  simulated,
}: {
  buyParams: BuyParams;
  minOuts: MinOuts;
  network: string;
  simulated: boolean;
}) {
  const values = [
    ["Amount in", `${formatUnits(BigInt(buyParams.amountIn), USDC_DECIMALS)} USDC`],
    ["Maximum price", `${formatUnits(BigInt(buyParams.maxUsdcPerEthX6), PRICE_X6_DECIMALS)} USDC / ETH`],
    ["Quoted output", `${formatUnits(BigInt(buyParams.quoteOut), WETH_DECIMALS)} WETH`],
    ["Maximum slippage", `${formatUnits(BigInt(buyParams.maxSlippageBps), 2)}%`],
    ["Price-floor minimum", `${formatUnits(BigInt(minOuts.priceFloorMinOutWethWei), WETH_DECIMALS)} WETH`],
    ["User-approved minimum", `${formatUnits(BigInt(minOuts.userApprovedMinOutWethWei), WETH_DECIMALS)} WETH`],
    ["Effective minimum", `${formatUnits(BigInt(minOuts.effectiveMinOutWethWei), WETH_DECIMALS)} WETH`],
    ["Deadline", `${dateFormat.format(buyParams.deadline * 1000)} UTC`],
    ["Network", network],
  ];

  return (
    <section aria-label="Approval summary" className="card border border-base-300 bg-base-100">
      <div className="card-body gap-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="card-title">Approval summary</h2>
          {simulated && <span className="badge badge-outline">Simulated</span>}
        </div>
        <dl className="m-0 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {values.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-base-content/70">{label}</dt>
              <dd className="break-words font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

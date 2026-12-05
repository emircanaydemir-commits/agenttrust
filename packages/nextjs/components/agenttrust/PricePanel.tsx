import {
  type GuardrailCheckStatus,
  buildGuardrailChecks,
  comparePrices,
  formatPriceDifference,
} from "~~/components/agenttrust/manual-presentation";
import { MAX_TWAP_PREMIUM_BPS, PRICE_X6_DECIMALS } from "~~/lib/constants";
import { formatBps, formatDecimal, formatUsdPerEth, formatUsdcPerEth } from "~~/lib/format";
import type { AnalysisResult } from "~~/lib/types";

const guardrailBadgeClasses: Record<GuardrailCheckStatus, string> = {
  pass: "bg-vote-yes text-vote-yes-content",
  fail: "bg-vote-no text-vote-no-content",
  unavailable: "bg-vote-abstain text-vote-abstain-content",
};

function PriceBar({
  label,
  value,
  width,
  quote = false,
}: {
  label: string;
  value: bigint;
  width: number;
  quote?: boolean;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
      <div className="text-sm font-semibold">
        {label}
        <span className="block text-xs font-normal text-base-content/70">USDC/ETH</span>
      </div>
      <div className="relative isolate flex min-h-10 items-center overflow-hidden rounded-lg bg-base-200">
        <div
          aria-hidden="true"
          className={`absolute inset-y-0 left-0 rounded-lg ${quote ? "bg-primary" : "bg-secondary"}`}
          style={{ width: `${width}%` }}
        />
        <span
          className={`z-10 ml-2 min-w-0 break-all rounded px-2 py-0.5 font-semibold tabular-nums ${quote ? "bg-primary text-primary-content" : "bg-secondary text-secondary-content"}`}
        >
          {formatDecimal(value, PRICE_X6_DECIMALS, 2)}
        </span>
      </div>
    </div>
  );
}

export function PricePanel({ result, loading }: { result: AnalysisResult | null | undefined; loading: boolean }) {
  const market = result?.market;
  const quote = result?.quote;
  const metrics = result?.agents.find(agent => agent.agent === "cost")?.metrics;
  const prices = comparePrices(quote?.quotedUsdcPerEthX6, metrics?.twapUsdcPerEthX6);
  const difference = prices.differenceBps === null ? null : formatPriceDifference(prices.differenceBps);
  const guardrails = result ? buildGuardrailChecks(result) : [];
  const figures = result
    ? [
        ["Quote", prices.quote ? formatUsdcPerEth(prices.quote) : "Unavailable"],
        ["Pool average", prices.average ? formatUsdcPerEth(prices.average) : "Unavailable"],
        ["Difference", difference ?? "Unavailable"],
        ["Threshold", formatBps(MAX_TWAP_PREMIUM_BPS)],
        ["Maximum price", formatUsdcPerEth(result.conditions.maxUsdcPerEthX6)],
        [
          market?.source === "mock" ? "Market price (simulated)" : "Market price (CoinGecko)",
          market ? `${formatUsdPerEth(market.priceUsdX8)} USD/ETH` : "Unavailable",
        ],
      ]
    : [];

  return (
    <section className="card border border-base-300 bg-base-100 shadow-sm" aria-label="Prices" aria-busy={loading}>
      <div className="card-body gap-5 p-5 sm:p-6">
        <div>
          <h1 className="m-0 text-3xl font-bold tracking-tight">USDC → WETH</h1>
          <p className="m-0 mt-2 text-base-content/70">Market analysis &amp; agent decision</p>
        </div>
        {result ? (
          <>
            <div className="grid gap-4">
              {prices.average && (
                <PriceBar label="Pool average (30 min)" value={prices.average} width={prices.averageWidth} />
              )}
              {prices.quote && <PriceBar label="Quote" value={prices.quote} width={prices.quoteWidth} quote />}
              {!prices.average && <p className="m-0 text-sm text-base-content/70">30-minute average unavailable</p>}
              {difference && (
                <span className="justify-self-end rounded-lg bg-secondary px-3 py-1 font-semibold text-secondary-content">
                  {difference}
                </span>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {figures.map(([label, value]) => (
                <div key={label} className="min-w-0 rounded-xl border border-base-300 bg-base-200 p-3">
                  <dt className="text-xs text-base-content/75">{label}</dt>
                  <dd className="mt-1 [overflow-wrap:anywhere] font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="rounded-xl border border-base-300 bg-base-200/60 p-4">
              <h2 className="m-0 text-sm font-semibold">Guardrail summary</h2>
              <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0 text-sm">
                {guardrails.map(row => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-base-300 bg-base-100 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <span className="font-medium">{row.label}</span>
                      <span className="block text-xs tabular-nums text-base-content/70">{row.detail}</span>
                    </div>
                    <span className={`badge badge-sm border-0 font-semibold ${guardrailBadgeClasses[row.status]}`}>
                      {row.badge}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            {quote && (
              <p className="m-0 text-sm text-base-content/70">
                Sepolia testnet pool prices can differ substantially from market prices.
              </p>
            )}
          </>
        ) : (
          <p className="m-0 rounded-xl bg-base-200 p-4 text-sm text-base-content/75" aria-live="polite">
            {loading
              ? "Fetching market data and a Uniswap quote…"
              : "Run an analysis to compare the quote with the pool average."}
          </p>
        )}
      </div>
    </section>
  );
}

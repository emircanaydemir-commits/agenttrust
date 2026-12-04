import { formatUsdPerEth, formatUsdcPerEth } from "~~/lib/format";
import type { AnalysisResult } from "~~/lib/types";

export function PricePanel({ market, quote }: Pick<AnalysisResult, "market" | "quote">) {
  const marketSource =
    market?.source === "coingecko" ? " (CoinGecko)" : market?.source === "mock" ? " (simulated)" : "";
  const quoteSource = quote?.quoteId.startsWith("mock-") ? " (simulated)" : "";
  return (
    <section className="card border border-base-300 bg-base-100" aria-label="Prices">
      <dl className="card-body grid gap-4 p-5 sm:grid-cols-2">
        <div>
          <dt className="text-sm text-base-content/70">Market price{marketSource}</dt>
          <dd className="break-all text-xl font-semibold tabular-nums">
            {market ? `${formatUsdPerEth(market.priceUsdX8)} USD / ETH` : "Unavailable"}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-base-content/70">Quoted buy price (Uniswap testnet pool){quoteSource}</dt>
          <dd className="break-all text-xl font-semibold tabular-nums">
            {quote ? formatUsdcPerEth(quote.quotedUsdcPerEthX6) : "Unavailable"}
          </dd>
          <dd className="mt-1 text-sm text-base-content/70">
            Testnet pool prices can differ a lot from the market price.
          </dd>
        </div>
      </dl>
    </section>
  );
}

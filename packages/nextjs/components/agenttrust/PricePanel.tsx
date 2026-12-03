import { formatUnits } from "viem";
import { PRICE_X6_DECIMALS, PRICE_X8_DECIMALS } from "~~/lib/constants";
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
            {market ? `$${formatUnits(BigInt(market.priceUsdX8), PRICE_X8_DECIMALS)} USD / ETH` : "Unavailable"}
          </dd>
        </div>
        <div>
          <dt className="text-sm text-base-content/70">Quoted buy price (Uniswap testnet pool){quoteSource}</dt>
          <dd className="break-all text-xl font-semibold tabular-nums">
            {quote ? `${formatUnits(BigInt(quote.quotedUsdcPerEthX6), PRICE_X6_DECIMALS)} USDC / ETH` : "Unavailable"}
          </dd>
          <dd className="mt-1 text-sm text-base-content/70">
            Testnet pool prices can differ a lot from the market price.
          </dd>
        </div>
      </dl>
    </section>
  );
}

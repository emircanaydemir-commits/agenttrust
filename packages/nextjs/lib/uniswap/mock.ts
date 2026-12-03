import type { QuoteProvider } from "./quote";
import { QuoteError } from "./quote";
import { QUOTE_TTL_S } from "~~/lib/constants";
import { quotedUsdcPerEthX6 } from "~~/lib/pricing/math";
import { nowUnixSeconds } from "~~/lib/time";

/**
 * Development-only quote: a fixed price on the local chain (31337).
 * quoteId always starts with "mock-" so the UI labels it as simulated and it is never shown as a real quote.
 */
export const MOCK_QUOTE_PRICE_USDC_PER_ETH_X6 = 1_600_000_000n; // 1,600 USDC per ETH
const MOCK_CHAIN_ID = 31337;
const MOCK_POOL_FEE = 500;
// Zero address = "no real token": TradeActions then takes USDC from TradeVault.USDC() (MockUSDC on 31337)
// instead of rejecting the quote as a token mismatch. Same convention as lib/mock/analysis-fixtures.ts.
const MOCK_USDC = "0x0000000000000000000000000000000000000000" as const;
const MOCK_WETH = "0x0000000000000000000000000000000000000000" as const;

export function createMockQuoteProvider(
  priceX6: bigint = MOCK_QUOTE_PRICE_USDC_PER_ETH_X6,
  now: () => number = nowUnixSeconds,
): QuoteProvider {
  let counter = 0;
  return {
    async getQuote(amountInUsdc6) {
      if (typeof amountInUsdc6 !== "bigint" || amountInUsdc6 <= 0n || priceX6 <= 0n) {
        throw new QuoteError("INVALID_DATA", "amountIn and price must be positive");
      }
      const quoteOut = (amountInUsdc6 * 10n ** 18n) / priceX6; // rounded down, like a real pool
      if (quoteOut === 0n) throw new QuoteError("INVALID_DATA", "Mock quote output is zero");
      const quotedAt = now();
      counter += 1;
      return {
        quoteId: `mock-${quotedAt}-${counter}`,
        chainId: MOCK_CHAIN_ID,
        tokenIn: MOCK_USDC,
        tokenOut: MOCK_WETH,
        poolFee: MOCK_POOL_FEE,
        amountInUsdc6: amountInUsdc6.toString(),
        quoteOutWethWei: quoteOut.toString(),
        quotedUsdcPerEthX6: quotedUsdcPerEthX6(amountInUsdc6, quoteOut).toString(),
        quotedAtUnixSeconds: quotedAt,
        quoteExpiresAtUnixSeconds: quotedAt + QUOTE_TTL_S,
      };
    },
  };
}

import { QUOTE_TTL_S } from "~~/lib/constants";
import { quotedUsdcPerEthX6 } from "~~/lib/pricing/math";
import { nowUnixSeconds } from "~~/lib/time";
import type { Quote } from "~~/lib/types";

/**
 * Uniswap v3 QuoterV2 quote adapter (ARCHITECTURE.md 7.3), server side only.
 * Quote and swap MUST use the same route: USDC -> WETH, same pool fee, sqrtPriceLimitX96 = 0
 * (TradeVault / SwapRouter02.exactInputSingle uses exactly these values).
 * getQuote may throw a QuoteError; analyze turns it into a data issue (-> NO_TRADE).
 */

export type QuoteErrorCode = "QUOTE_UNAVAILABLE" | "INVALID_DATA";

export class QuoteError extends Error {
  constructor(
    readonly code: QuoteErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "QuoteError";
  }
}

export interface QuoteProvider {
  getQuote(amountInUsdc6: bigint): Promise<Quote>;
}

export interface QuoteRoute {
  chainId: number;
  usdc: `0x${string}`;
  weth: `0x${string}`;
  poolFee: number;
  quoterV2: `0x${string}`;
}

/** QuoterV2.quoteExactInputSingle (Uniswap v3-periphery). Not view: called with eth_call via simulateContract. */
export const QUOTER_V2_ABI = [
  {
    type: "function",
    name: "quoteExactInputSingle",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "params",
        type: "tuple",
        components: [
          { name: "tokenIn", type: "address" },
          { name: "tokenOut", type: "address" },
          { name: "amountIn", type: "uint256" },
          { name: "fee", type: "uint24" },
          { name: "sqrtPriceLimitX96", type: "uint160" },
        ],
      },
    ],
    outputs: [
      { name: "amountOut", type: "uint256" },
      { name: "sqrtPriceX96After", type: "uint160" },
      { name: "initializedTicksCrossed", type: "uint32" },
      { name: "gasEstimate", type: "uint256" },
    ],
  },
] as const;

/** The part of a viem PublicClient this adapter needs (easy to fake in tests). */
export interface QuoteClient {
  simulateContract(args: {
    address: `0x${string}`;
    abi: typeof QUOTER_V2_ABI;
    functionName: "quoteExactInputSingle";
    args: readonly [
      {
        tokenIn: `0x${string}`;
        tokenOut: `0x${string}`;
        amountIn: bigint;
        fee: number;
        sqrtPriceLimitX96: bigint;
      },
    ];
  }): Promise<{ result: readonly [bigint, bigint, number, bigint] }>;
}

export const QUOTE_TIMEOUT_MS = 5_000;

export interface UniswapQuoteOptions {
  client: QuoteClient;
  route: QuoteRoute;
  now?: () => number;
  timeoutMs?: number;
  newQuoteId?: () => string;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new QuoteError("QUOTE_UNAVAILABLE", "QuoterV2 call timed out")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function createUniswapQuoteProvider(options: UniswapQuoteOptions): QuoteProvider {
  const {
    client,
    route,
    now = nowUnixSeconds,
    timeoutMs = QUOTE_TIMEOUT_MS,
    newQuoteId = () => globalThis.crypto.randomUUID(),
  } = options;

  return {
    async getQuote(amountInUsdc6) {
      if (typeof amountInUsdc6 !== "bigint" || amountInUsdc6 <= 0n) {
        throw new QuoteError("INVALID_DATA", "amountIn must be a positive bigint");
      }

      let amountOut: bigint;
      try {
        const { result } = await withTimeout(
          client.simulateContract({
            address: route.quoterV2,
            abi: QUOTER_V2_ABI,
            functionName: "quoteExactInputSingle",
            args: [
              {
                tokenIn: route.usdc,
                tokenOut: route.weth,
                amountIn: amountInUsdc6,
                fee: route.poolFee,
                sqrtPriceLimitX96: 0n,
              },
            ],
          }),
          timeoutMs,
        );
        amountOut = result[0];
      } catch (error) {
        if (error instanceof QuoteError) throw error;
        throw new QuoteError("QUOTE_UNAVAILABLE", "QuoterV2 call failed");
      }

      if (typeof amountOut !== "bigint" || amountOut <= 0n) {
        throw new QuoteError("INVALID_DATA", "QuoterV2 returned zero output");
      }

      let price: bigint;
      try {
        price = quotedUsdcPerEthX6(amountInUsdc6, amountOut);
      } catch {
        throw new QuoteError("INVALID_DATA", "Quote is outside supported price math limits");
      }

      const quotedAt = now();
      return {
        quoteId: newQuoteId(),
        chainId: route.chainId,
        tokenIn: route.usdc,
        tokenOut: route.weth,
        poolFee: route.poolFee,
        amountInUsdc6: amountInUsdc6.toString(),
        quoteOutWethWei: amountOut.toString(),
        quotedUsdcPerEthX6: price.toString(),
        quotedAtUnixSeconds: quotedAt,
        quoteExpiresAtUnixSeconds: quotedAt + QUOTE_TTL_S,
      };
    },
  };
}

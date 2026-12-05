import { QuoteError } from "./quote";
import { TWAP_WINDOW_S } from "~~/lib/constants";
import { nowUnixSeconds } from "~~/lib/time";

/**
 * Uniswap v3 pool TWAP reader, server side only.
 * Reads the pool's own on-chain oracle (IUniswapV3Pool.observe) for the same USDC/WETH pool and fee
 * tier the quote and the swap use. The Cost agent compares the live quote with this average, so a
 * pool price that was pushed away from its recent average cannot pass as a normal quote.
 * The pool address is looked up from the official factory (never typed in by hand).
 * getTwap may throw a QuoteError; analyze turns it into "TWAP unavailable" (Cost votes NO).
 */

export interface PoolTwap {
  pool: `0x${string}`;
  windowSeconds: number;
  /** Time-weighted average tick over the window (rounded down, like Uniswap's OracleLibrary). */
  averageTick: number;
  /** Average price over the window, same unit as Quote.quotedUsdcPerEthX6. No fee or price impact. */
  twapUsdcPerEthX6: string;
  observedAtUnixSeconds: number;
}

export interface TwapProvider {
  getTwap(): Promise<PoolTwap>;
}

export interface TwapRoute {
  chainId: number;
  usdc: `0x${string}`;
  weth: `0x${string}`;
  poolFee: number;
  factory: `0x${string}`;
}

/** IUniswapV3Factory.getPool (Uniswap v3-core). */
export const FACTORY_ABI = [
  {
    type: "function",
    name: "getPool",
    stateMutability: "view",
    inputs: [
      { name: "tokenA", type: "address" },
      { name: "tokenB", type: "address" },
      { name: "fee", type: "uint24" },
    ],
    outputs: [{ name: "pool", type: "address" }],
  },
] as const;

/** IUniswapV3Pool.observe (Uniswap v3-core). Reverts with "OLD" when the window is older than the pool's history. */
export const POOL_OBSERVE_ABI = [
  {
    type: "function",
    name: "observe",
    stateMutability: "view",
    inputs: [{ name: "secondsAgos", type: "uint32[]" }],
    outputs: [
      { name: "tickCumulatives", type: "int56[]" },
      { name: "secondsPerLiquidityCumulativeX128s", type: "uint160[]" },
    ],
  },
] as const;

/**
 * The part of a viem PublicClient this adapter needs (easy to fake in tests).
 * Results are typed unknown on purpose: every value is checked at runtime before use.
 */
export interface TwapClient {
  readContract(args: {
    address: `0x${string}`;
    abi: typeof FACTORY_ABI | typeof POOL_OBSERVE_ABI;
    functionName: "getPool" | "observe";
    args: readonly unknown[];
  }): Promise<unknown>;
}

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";
// Uniswap v3 TickMath bounds.
const MIN_TICK = -887272;
const MAX_TICK = 887272;
const ONE_ETHER = 1e18;

/** Average tick between two cumulative readings, rounded toward negative infinity (OracleLibrary.consult). */
export function averageTick(tickCumulativeStart: bigint, tickCumulativeEnd: bigint, windowSeconds: number): number {
  if (!Number.isSafeInteger(windowSeconds) || windowSeconds <= 0) {
    throw new QuoteError("INVALID_DATA", "TWAP window must be a positive integer");
  }
  const delta = tickCumulativeEnd - tickCumulativeStart;
  const window = BigInt(windowSeconds);
  let tick = delta / window;
  if (delta < 0n && delta % window !== 0n) tick -= 1n;
  if (tick < BigInt(MIN_TICK) || tick > BigInt(MAX_TICK)) {
    throw new QuoteError("INVALID_DATA", "TWAP tick is outside the Uniswap v3 range");
  }
  return Number(tick);
}

/**
 * Converts a pool tick to USDC per ETH with 6 decimals.
 * A v3 tick means price = 1.0001^tick, in raw token1 units per raw token0 unit.
 * Floating point is used on purpose: the result feeds a tolerance check measured in whole basis
 * points, and the error here is far below one basis point. It is never used to build swap amounts.
 */
export function tickToUsdcPerEthX6(tick: number, usdcIsToken0: boolean): bigint {
  if (!Number.isInteger(tick) || tick < MIN_TICK || tick > MAX_TICK) {
    throw new QuoteError("INVALID_DATA", "Tick is outside the Uniswap v3 range");
  }
  const token1PerToken0 = Math.exp(tick * Math.log(1.0001));
  // USDC is token0: ratio = WETH wei per USDC unit -> USDC units per 1 ETH = 1e18 / ratio.
  // WETH is token0: ratio = USDC units per WETH wei -> USDC units per 1 ETH = ratio * 1e18.
  const usdcUnitsPerEth = usdcIsToken0 ? ONE_ETHER / token1PerToken0 : token1PerToken0 * ONE_ETHER;
  if (!Number.isFinite(usdcUnitsPerEth) || usdcUnitsPerEth < 1 || usdcUnitsPerEth > Number.MAX_SAFE_INTEGER) {
    throw new QuoteError("INVALID_DATA", "TWAP price is outside supported limits");
  }
  return BigInt(Math.round(usdcUnitsPerEth));
}

export const TWAP_TIMEOUT_MS = 5_000;

export interface UniswapTwapOptions {
  client: TwapClient;
  route: TwapRoute;
  windowSeconds?: number;
  now?: () => number;
  timeoutMs?: number;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new QuoteError("QUOTE_UNAVAILABLE", "Pool TWAP call timed out")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function createUniswapTwapProvider(options: UniswapTwapOptions): TwapProvider {
  const { client, route, windowSeconds = TWAP_WINDOW_S, now = nowUnixSeconds, timeoutMs = TWAP_TIMEOUT_MS } = options;
  const usdcIsToken0 = route.usdc.toLowerCase() < route.weth.toLowerCase();
  let pool: `0x${string}` | null = null;

  return {
    async getTwap() {
      let cumulatives: unknown;
      try {
        if (!pool) {
          const found = await withTimeout(
            client.readContract({
              address: route.factory,
              abi: FACTORY_ABI,
              functionName: "getPool",
              args: [route.usdc, route.weth, route.poolFee],
            }),
            timeoutMs,
          );
          if (typeof found !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(found) || found.toLowerCase() === ZERO_ADDRESS) {
            throw new QuoteError("QUOTE_UNAVAILABLE", "No Uniswap v3 pool for this route");
          }
          pool = found as `0x${string}`;
        }
        const result = await withTimeout(
          client.readContract({
            address: pool,
            abi: POOL_OBSERVE_ABI,
            functionName: "observe",
            args: [[windowSeconds, 0]],
          }),
          timeoutMs,
        );
        cumulatives = Array.isArray(result) ? result[0] : undefined;
      } catch (error) {
        if (error instanceof QuoteError) throw error;
        throw new QuoteError("QUOTE_UNAVAILABLE", "Pool TWAP call failed");
      }

      if (!Array.isArray(cumulatives) || cumulatives.length !== 2 || cumulatives.some(v => typeof v !== "bigint")) {
        throw new QuoteError("INVALID_DATA", "Pool returned an unexpected TWAP observation");
      }
      const [start, end] = cumulatives as [bigint, bigint];
      const tick = averageTick(start, end, windowSeconds);
      return {
        pool,
        windowSeconds,
        averageTick: tick,
        twapUsdcPerEthX6: tickToUsdcPerEthX6(tick, usdcIsToken0).toString(),
        observedAtUnixSeconds: now(),
      };
    },
  };
}

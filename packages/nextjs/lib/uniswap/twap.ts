import { QuoteError } from "./quote";
import { ONE_ETHER_WEI, TWAP_WINDOW_S } from "~~/lib/constants";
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

// Q128.128 multipliers from Uniswap v3-core TickMath.getSqrtRatioAtTick, one per bit of |tick|.
// Source: https://github.com/Uniswap/v3-core/blob/main/contracts/libraries/TickMath.sol
const TICK_MULTIPLIERS: readonly bigint[] = [
  0xfffcb933bd6fad37aa2d162d1a594001n,
  0xfff97272373d413259a46990580e213an,
  0xfff2e50f5f656932ef12357cf3c7fdccn,
  0xffe5caca7e10e4e61c3624eaa0941cd0n,
  0xffcb9843d60f6159c9db58835c926644n,
  0xff973b41fa98c081472e6896dfb254c0n,
  0xff2ea16466c96a3843ec78b326b52861n,
  0xfe5dee046a99a2a811c461f1969c3053n,
  0xfcbe86c7900a88aedcffc83b479aa3a4n,
  0xf987a7253ac413176f2b074cf7815e54n,
  0xf3392b0822b70005940c7a398e4b70f3n,
  0xe7159475a2c29b7443b29c7fa6e889d9n,
  0xd097f3bdfd2022b8845ad8f792aa5825n,
  0xa9f746462d870fdf8a65dc1f90e061e5n,
  0x70d869a156d2a1b890bb3df62baf32f7n,
  0x31be135f97d08fd981231505542fcfa6n,
  0x9aa508b5b7a84e1c677de54f3e99bc9n,
  0x5d6af8dedb81196699c329225ee604n,
  0x2216e584f5fa1ea926041bedfe98n,
  0x48a170391f7dc42444e8fa2n,
];
const Q128 = 1n << 128n;
const Q192 = 1n << 192n;
const UINT256_MAX = (1n << 256n) - 1n;

/**
 * sqrt(1.0001^tick) as a Q64.96 fixed-point number: a bigint port of Uniswap v3-core
 * TickMath.getSqrtRatioAtTick, step for step (same constants, same rounding up at the end).
 */
export function getSqrtRatioAtTick(tick: number): bigint {
  if (!Number.isInteger(tick) || tick < MIN_TICK || tick > MAX_TICK) {
    throw new QuoteError("INVALID_DATA", "Tick is outside the Uniswap v3 range");
  }
  const absTick = BigInt(Math.abs(tick));
  let ratio = Q128;
  TICK_MULTIPLIERS.forEach((multiplier, bit) => {
    if ((absTick >> BigInt(bit)) & 1n) ratio = (ratio * multiplier) >> 128n;
  });
  if (tick > 0) ratio = UINT256_MAX / ratio;
  return (ratio >> 32n) + (ratio % (1n << 32n) === 0n ? 0n : 1n);
}

/**
 * Converts a pool tick to USDC per ETH with 6 decimals, in bigint math only (CLAUDE.md rule 4).
 * The pool price is (sqrtPriceX96 / 2^96)^2, in raw token1 units per raw token0 unit.
 * Rounded down: a slightly lower average makes the Cost check stricter, never looser.
 */
export function tickToUsdcPerEthX6(tick: number, usdcIsToken0: boolean): bigint {
  const sqrtPriceX96 = getSqrtRatioAtTick(tick);
  const ratioX192 = sqrtPriceX96 * sqrtPriceX96;
  // USDC is token0: ratio = WETH wei per USDC unit -> USDC units per 1 ETH = 1e18 / ratio.
  // WETH is token0: ratio = USDC units per WETH wei -> USDC units per 1 ETH = ratio * 1e18.
  const usdcUnitsPerEth = usdcIsToken0 ? (ONE_ETHER_WEI * Q192) / ratioX192 : (ratioX192 * ONE_ETHER_WEI) / Q192;
  if (usdcUnitsPerEth <= 0n) {
    throw new QuoteError("INVALID_DATA", "TWAP price is outside supported limits");
  }
  return usdcUnitsPerEth;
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

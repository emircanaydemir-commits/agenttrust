import { describe, expect, it, vi } from "vitest";
import { getUniswapConfig } from "~~/lib/uniswap/config";
import { QuoteError } from "~~/lib/uniswap/quote";
import {
  type TwapRoute,
  averageTick,
  createUniswapTwapProvider,
  getSqrtRatioAtTick,
  tickToUsdcPerEthX6,
} from "~~/lib/uniswap/twap";

const NOW = 1_796_470_000;
const config = getUniswapConfig(11155111)!;
const route: TwapRoute = {
  chainId: config.chainId,
  usdc: config.usdc as `0x${string}`,
  weth: config.weth as `0x${string}`,
  poolFee: config.poolFee,
  factory: config.factory as `0x${string}`,
};
const POOL = config.pool as `0x${string}`;
// Tick read from the Sepolia USDC/WETH fee-500 pool on 4 Dec 2026 (read-only check).
const SEPOLIA_TICK = 168731;

type Call = { functionName: string; address: string; args: readonly unknown[] };

function fakeClient(observe: () => Promise<unknown>, pool: string = POOL) {
  const readContract = vi.fn(async (call: Call) => (call.functionName === "getPool" ? pool : observe()));
  return { readContract };
}
const cumulatives = (start: bigint, end: bigint) => async () =>
  [
    [start, end],
    [0n, 0n],
  ] as const;

describe("averageTick", () => {
  it("divides the cumulative difference by the window", () => {
    expect(averageTick(0n, BigInt(SEPOLIA_TICK) * 1800n, 1800)).toBe(SEPOLIA_TICK);
  });
  it("rounds toward negative infinity like Uniswap's OracleLibrary", () => {
    expect(averageTick(0n, -1n, 1800)).toBe(-1);
    expect(averageTick(0n, -1800n, 1800)).toBe(-1);
    expect(averageTick(0n, 1799n, 1800)).toBe(0);
  });
  it("rejects a bad window or an out-of-range tick", () => {
    expect(() => averageTick(0n, 1n, 0)).toThrow(QuoteError);
    expect(() => averageTick(0n, 887273n * 1800n, 1800)).toThrow(QuoteError);
  });
});

describe("getSqrtRatioAtTick (bigint port of Uniswap v3-core TickMath)", () => {
  it("matches the official constants at the range limits and at tick 0", () => {
    // MIN_SQRT_RATIO and MAX_SQRT_RATIO from TickMath.sol; tick 0 is exactly 2^96.
    expect(getSqrtRatioAtTick(-887272)).toBe(4295128739n);
    expect(getSqrtRatioAtTick(887272)).toBe(1461446703485210103287273052203988822378723970342n);
    expect(getSqrtRatioAtTick(0)).toBe(1n << 96n);
  });
  it("grows with the tick", () => {
    expect(getSqrtRatioAtTick(SEPOLIA_TICK + 1)).toBeGreaterThan(getSqrtRatioAtTick(SEPOLIA_TICK));
    expect(getSqrtRatioAtTick(-1)).toBeLessThan(1n << 96n);
  });
  it("rejects ticks outside the v3 range and non-integers", () => {
    expect(() => getSqrtRatioAtTick(887273)).toThrow(QuoteError);
    expect(() => getSqrtRatioAtTick(-887273)).toThrow(QuoteError);
    expect(() => getSqrtRatioAtTick(1.5)).toThrow(QuoteError);
  });
});

describe("tickToUsdcPerEthX6", () => {
  it("returns a bigint and uses no floating point: tick 0 is exactly 1e18 raw USDC units per ETH", () => {
    expect(tickToUsdcPerEthX6(0, true)).toBe(10n ** 18n);
    expect(tickToUsdcPerEthX6(0, false)).toBe(10n ** 18n);
  });
  it("reference vectors, USDC as token0 (our Sepolia pool)", () => {
    expect(tickToUsdcPerEthX6(SEPOLIA_TICK, true)).toBe(47_040_523_657n); // 47,040.52 USDC/ETH
    expect(tickToUsdcPerEthX6(168782, true)).toBe(46_801_239_643n); // live 30-minute average, 5 Dec 2026
  });
  it("reference vectors, WETH as token0 (opposite token order)", () => {
    expect(tickToUsdcPerEthX6(-SEPOLIA_TICK, false)).toBe(47_040_523_657n);
    expect(tickToUsdcPerEthX6(-168782, false)).toBe(46_801_239_643n);
  });
  it("gives a lower ETH price for a higher tick when USDC is token0", () => {
    expect(tickToUsdcPerEthX6(SEPOLIA_TICK + 100, true)).toBeLessThan(tickToUsdcPerEthX6(SEPOLIA_TICK, true));
  });
  it("one tick moves the price by about one basis point", () => {
    const here = tickToUsdcPerEthX6(SEPOLIA_TICK, true);
    const next = tickToUsdcPerEthX6(SEPOLIA_TICK - 1, true);
    expect(((next - here) * 1_000_000n) / here).toBe(100n); // 1.0001x, in parts per million
  });
  it("rejects ticks outside the v3 range and prices that round down to zero", () => {
    expect(() => tickToUsdcPerEthX6(887273, true)).toThrow(QuoteError);
    expect(() => tickToUsdcPerEthX6(1.5, true)).toThrow(QuoteError);
    expect(() => tickToUsdcPerEthX6(800000, true)).toThrow(QuoteError);
  });
});

describe("createUniswapTwapProvider", () => {
  it("finds the pool through the factory and observes the 30-minute window", async () => {
    const client = fakeClient(cumulatives(1_000n, 1_000n + BigInt(SEPOLIA_TICK) * 1800n));
    const twap = await createUniswapTwapProvider({ client, route, now: () => NOW }).getTwap();

    expect(client.readContract).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        address: "0x0227628f3F023bb0B980b67D528571c95c6DaC1c",
        functionName: "getPool",
        args: [route.usdc, route.weth, 500],
      }),
    );
    expect(client.readContract).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ address: POOL, functionName: "observe", args: [[1800, 0]] }),
    );
    expect(twap).toEqual({
      pool: POOL,
      windowSeconds: 1800,
      averageTick: SEPOLIA_TICK,
      twapUsdcPerEthX6: "47040523657",
      observedAtUnixSeconds: NOW,
    });
  });

  it("looks the pool up only once", async () => {
    const client = fakeClient(cumulatives(0n, BigInt(SEPOLIA_TICK) * 1800n));
    const provider = createUniswapTwapProvider({ client, route, now: () => NOW });
    await provider.getTwap();
    await provider.getTwap();
    expect(client.readContract.mock.calls.filter(([call]) => call.functionName === "getPool")).toHaveLength(1);
  });

  it("fails as QUOTE_UNAVAILABLE when the pool does not exist", async () => {
    const client = fakeClient(cumulatives(0n, 0n), "0x0000000000000000000000000000000000000000");
    await expect(createUniswapTwapProvider({ client, route }).getTwap()).rejects.toMatchObject({
      code: "QUOTE_UNAVAILABLE",
    });
  });

  it("fails as QUOTE_UNAVAILABLE when observe reverts or times out, without leaking the cause", async () => {
    const reverted = fakeClient(() => Promise.reject(new Error("OLD https://rpc.example/secret-key")));
    await expect(createUniswapTwapProvider({ client: reverted, route }).getTwap()).rejects.toMatchObject({
      code: "QUOTE_UNAVAILABLE",
      message: "Pool TWAP call failed",
    });
    const hanging = fakeClient(() => new Promise(() => undefined));
    await expect(createUniswapTwapProvider({ client: hanging, route, timeoutMs: 5 }).getTwap()).rejects.toMatchObject({
      code: "QUOTE_UNAVAILABLE",
    });
  });

  it("fails as INVALID_DATA on a malformed observation", async () => {
    const client = fakeClient(async () => [[1n], [0n]]);
    await expect(createUniswapTwapProvider({ client, route }).getTwap()).rejects.toMatchObject({
      code: "INVALID_DATA",
    });
  });
});

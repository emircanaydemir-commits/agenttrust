import { describe, expect, it, vi } from "vitest";
import { cost } from "~~/lib/agents/cost";
import { quotedUsdcPerEthX6 } from "~~/lib/pricing/math";
import { getUniswapConfig } from "~~/lib/uniswap/config";
import { resolveQuoteRoute } from "~~/lib/uniswap/index";
import { createMockQuoteProvider } from "~~/lib/uniswap/mock";
import { QuoteError, type QuoteRoute, createUniswapQuoteProvider } from "~~/lib/uniswap/quote";

const NOW = 1_796_330_000;
const SEPOLIA = 11155111;
const config = getUniswapConfig(SEPOLIA)!;
const route: QuoteRoute = {
  chainId: SEPOLIA,
  usdc: config.usdc as `0x${string}`,
  weth: config.weth as `0x${string}`,
  poolFee: config.poolFee,
  quoterV2: config.quoterV2 as `0x${string}`,
};

// Real Sepolia QuoterV2 answer for 5 USDC on fee 500 (3 Dec 2026, block 12264694, docs/UNISWAP_NOTES.md)
const SEPOLIA_QUOTE_OUT = 105722226776051n;

function fakeClient(amountOut: bigint | (() => Promise<never>)) {
  return {
    simulateContract: vi.fn(async () => {
      if (typeof amountOut === "function") return amountOut();
      return { result: [amountOut, 0n, 1, 90_000n] as const };
    }),
  };
}

describe("createUniswapQuoteProvider", () => {
  it("calls QuoterV2 with the same route the swap uses", async () => {
    const client = fakeClient(SEPOLIA_QUOTE_OUT);
    const provider = createUniswapQuoteProvider({ client, route, now: () => NOW, newQuoteId: () => "q1" });
    await provider.getQuote(5_000_000n);

    expect(client.simulateContract).toHaveBeenCalledWith(
      expect.objectContaining({
        address: "0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3",
        functionName: "quoteExactInputSingle",
        args: [
          {
            tokenIn: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
            tokenOut: "0xfff9976782d46cc05630d1f6ebab18b2324d6b14",
            amountIn: 5_000_000n,
            fee: 500,
            sqrtPriceLimitX96: 0n,
          },
        ],
      }),
    );
  });

  it("returns a Quote with price math and a 90 s expiry", async () => {
    const provider = createUniswapQuoteProvider({
      client: fakeClient(SEPOLIA_QUOTE_OUT),
      route,
      now: () => NOW,
      newQuoteId: () => "q1",
    });
    expect(await provider.getQuote(5_000_000n)).toEqual({
      quoteId: "q1",
      chainId: SEPOLIA,
      tokenIn: route.usdc,
      tokenOut: route.weth,
      poolFee: 500,
      amountInUsdc6: "5000000",
      quoteOutWethWei: "105722226776051",
      quotedUsdcPerEthX6: quotedUsdcPerEthX6(5_000_000n, SEPOLIA_QUOTE_OUT).toString(),
      quotedAtUnixSeconds: NOW,
      quoteExpiresAtUnixSeconds: NOW + 90,
    });
  });

  it("Sepolia test pool price is ~47,294 USDC/ETH (testnet price, not market)", async () => {
    const quote = await createUniswapQuoteProvider({
      client: fakeClient(SEPOLIA_QUOTE_OUT),
      route,
      now: () => NOW,
    }).getQuote(5_000_000n);
    expect(BigInt(quote.quotedUsdcPerEthX6) / 1_000_000n).toBe(47_293n);
  });

  it("feeds the Cost agent: max price below the pool price is vetoed, above it passes", async () => {
    const quote = await createUniswapQuoteProvider({
      client: fakeClient(SEPOLIA_QUOTE_OUT),
      route,
      now: () => NOW,
    }).getQuote(5_000_000n);
    const base = { amountInUsdc6: "5000000", riskProfile: "high" as const, maxSlippageBps: 100 };
    expect(cost(quote, { ...base, maxUsdcPerEthX6: "3200000000" }, NOW)).toMatchObject({
      vote: "NO",
      reasonCode: "COST_VETO",
    });
    expect(cost(quote, { ...base, maxUsdcPerEthX6: "50000000000" }, NOW).vote).toBe("YES");
  });

  it.each([0n, -1n])("rejects amountIn %s without calling the chain", async amountIn => {
    const client = fakeClient(SEPOLIA_QUOTE_OUT);
    const provider = createUniswapQuoteProvider({ client, route, now: () => NOW });
    await expect(provider.getQuote(amountIn)).rejects.toMatchObject({ code: "INVALID_DATA" });
    expect(client.simulateContract).not.toHaveBeenCalled();
  });

  it("zero output -> INVALID_DATA", async () => {
    const provider = createUniswapQuoteProvider({ client: fakeClient(0n), route, now: () => NOW });
    await expect(provider.getQuote(5_000_000n)).rejects.toMatchObject({ code: "INVALID_DATA" });
  });

  it("RPC or revert error -> QUOTE_UNAVAILABLE", async () => {
    const client = fakeClient(() => Promise.reject(new Error("execution reverted")));
    const error = await createUniswapQuoteProvider({ client, route, now: () => NOW })
      .getQuote(5_000_000n)
      .catch(e => e);
    expect(error).toBeInstanceOf(QuoteError);
    expect(error.code).toBe("QUOTE_UNAVAILABLE");
  });

  it("times out -> QUOTE_UNAVAILABLE", async () => {
    const client = fakeClient(() => new Promise<never>(() => {}));
    const provider = createUniswapQuoteProvider({ client, route, now: () => NOW, timeoutMs: 20 });
    await expect(provider.getQuote(5_000_000n)).rejects.toMatchObject({ code: "QUOTE_UNAVAILABLE" });
  });
});

describe("resolveQuoteRoute", () => {
  const env = {
    NEXT_PUBLIC_CHAIN_ID: SEPOLIA,
    USDC_ADDRESS: config.usdc.toUpperCase().replace("0X", "0x"),
    WETH_ADDRESS: config.weth,
    POOL_FEE: 500,
    QUOTER_V2_ADDRESS: config.quoterV2,
  };

  it("accepts env that matches the official config (case-insensitive)", () => {
    expect(resolveQuoteRoute(env)).toEqual(route);
  });

  it.each([
    ["USDC_ADDRESS", { USDC_ADDRESS: "0x0000000000000000000000000000000000000001" }],
    ["POOL_FEE", { POOL_FEE: 3000 }],
    ["QUOTER_V2_ADDRESS", { QUOTER_V2_ADDRESS: undefined }],
  ])("rejects a mismatched %s", (key, override) => {
    expect(() => resolveQuoteRoute({ ...env, ...override })).toThrow(key);
  });

  it("rejects an unsupported chain", () => {
    expect(() => resolveQuoteRoute({ ...env, NEXT_PUBLIC_CHAIN_ID: 1 })).toThrow("Unsupported chain");
  });
});

describe("mock quote provider", () => {
  it("is labelled mock and prices at 1,600 USDC/ETH", async () => {
    const quote = await createMockQuoteProvider(undefined, () => NOW).getQuote(100_000_000n);
    expect(quote.quoteId.startsWith("mock-")).toBe(true);
    expect(quote.chainId).toBe(31337);
    // zero-address tokens so TradeActions reads USDC from TradeVault.USDC() instead of flagging a mismatch
    expect(quote.tokenIn).toBe("0x0000000000000000000000000000000000000000");
    expect(quote.quoteOutWethWei).toBe("62500000000000000"); // 100 USDC / 1600
    expect(quote.quotedUsdcPerEthX6).toBe("1600000000");
    expect(quote.quoteExpiresAtUnixSeconds).toBe(NOW + 90);
  });

  it("rejects zero amount", async () => {
    await expect(createMockQuoteProvider().getQuote(0n)).rejects.toMatchObject({ code: "INVALID_DATA" });
  });
});

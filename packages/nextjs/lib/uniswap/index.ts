import { getUniswapConfig } from "./config";
import { createMockQuoteProvider } from "./mock";
import { QuoteError, type QuoteProvider, type QuoteRoute, createUniswapQuoteProvider } from "./quote";
import { type TwapProvider, createUniswapTwapProvider } from "./twap";
import { createPublicClient, http } from "viem";
import { getServerEnv } from "~~/lib/env";

export * from "./quote";
export * from "./twap";

/**
 * Builds the quote route from env and checks it against the official addresses in config.ts.
 * Any mismatch is a configuration error: we never quote on a route we did not verify.
 * Throws QuoteError("QUOTE_UNAVAILABLE") so callers can treat it as a known quote issue.
 */
export function resolveQuoteRoute(env: {
  NEXT_PUBLIC_CHAIN_ID?: number;
  USDC_ADDRESS?: string;
  WETH_ADDRESS?: string;
  POOL_FEE?: number;
  QUOTER_V2_ADDRESS?: string;
}): QuoteRoute {
  const config = env.NEXT_PUBLIC_CHAIN_ID === undefined ? undefined : getUniswapConfig(env.NEXT_PUBLIC_CHAIN_ID);
  if (!config)
    throw new QuoteError("QUOTE_UNAVAILABLE", `Unsupported chain for quotes: ${env.NEXT_PUBLIC_CHAIN_ID ?? "unset"}`);

  const same = (a: string | undefined, b: string) => a !== undefined && a.toLowerCase() === b.toLowerCase();
  const mismatched = [
    same(env.USDC_ADDRESS, config.usdc) ? null : "USDC_ADDRESS",
    same(env.WETH_ADDRESS, config.weth) ? null : "WETH_ADDRESS",
    env.POOL_FEE === config.poolFee ? null : "POOL_FEE",
    same(env.QUOTER_V2_ADDRESS, config.quoterV2) ? null : "QUOTER_V2_ADDRESS",
  ].filter(Boolean);
  if (mismatched.length > 0) {
    throw new QuoteError(
      "QUOTE_UNAVAILABLE",
      `Env does not match lib/uniswap/config.ts for chain ${config.chainId}: ${mismatched.join(", ")}`,
    );
  }
  return {
    chainId: config.chainId,
    usdc: hexAddress(config.usdc),
    weth: hexAddress(config.weth),
    poolFee: config.poolFee,
    quoterV2: hexAddress(config.quoterV2),
  };
}

function hexAddress(value: string): `0x${string}` {
  if (!/^0x[0-9a-fA-F]{40}$/.test(value)) {
    throw new QuoteError("QUOTE_UNAVAILABLE", `Invalid address in lib/uniswap/config.ts: ${value}`);
  }
  return value as `0x${string}`;
}

let provider: QuoteProvider | null = null;

/** A provider whose every quote fails with the given error: analyze turns it into a data issue (NO_TRADE). */
export function createUnavailableQuoteProvider(error: QuoteError): QuoteProvider {
  return { getQuote: () => Promise.reject(error) };
}

/**
 * Server side only (RPC_URL may hold a provider key). Singleton. USE_MOCKS=true -> mock quotes.
 * A route config error (QuoteError) does not throw here: it yields a provider that always fails,
 * so /api/analyze answers 200 NO_TRADE + QUOTE_UNAVAILABLE instead of 500. Other errors still throw.
 */
export function getQuoteProvider(): QuoteProvider {
  if (provider) return provider;
  const env = getServerEnv();
  if (env.USE_MOCKS) {
    provider = createMockQuoteProvider();
    return provider;
  }
  let route: QuoteRoute;
  try {
    route = resolveQuoteRoute(env);
  } catch (error) {
    if (!(error instanceof QuoteError)) throw error;
    // Message lists only variable names, never values.
    console.error("[uniswap] quote route config error:", error.message);
    provider = createUnavailableQuoteProvider(error);
    return provider;
  }
  const client = createPublicClient({ transport: http(env.RPC_URL, { timeout: 5_000, retryCount: 1 }) });
  provider = createUniswapQuoteProvider({ client, route });
  return provider;
}

let twapProvider: TwapProvider | null | undefined;

/**
 * Server side only. Singleton. Reads the average price of the same pool the quote route uses.
 * USE_MOCKS=true -> null: the local chain has no Uniswap pool, so the Cost agent skips the check
 * (nothing is simulated). A route config error yields a provider that always fails, so Cost votes NO.
 */
export function getTwapProvider(): TwapProvider | null {
  if (twapProvider !== undefined) return twapProvider;
  const env = getServerEnv();
  if (env.USE_MOCKS) {
    twapProvider = null;
    return twapProvider;
  }
  try {
    const route = resolveQuoteRoute(env);
    const factory = hexAddress(getUniswapConfig(route.chainId)!.factory);
    const client = createPublicClient({ transport: http(env.RPC_URL, { timeout: 5_000, retryCount: 1 }) });
    twapProvider = createUniswapTwapProvider({
      client: { readContract: args => client.readContract(args as Parameters<typeof client.readContract>[0]) },
      route: { chainId: route.chainId, usdc: route.usdc, weth: route.weth, poolFee: route.poolFee, factory },
    });
  } catch (error) {
    if (!(error instanceof QuoteError)) throw error;
    console.error("[uniswap] TWAP route config error:", error.message);
    twapProvider = { getTwap: () => Promise.reject(error) };
  }
  return twapProvider;
}

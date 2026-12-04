import { getUniswapConfig } from "./config";
import { createMockQuoteProvider } from "./mock";
import { type QuoteProvider, type QuoteRoute, createUniswapQuoteProvider } from "./quote";
import { createPublicClient, http } from "viem";
import { getServerEnv } from "~~/lib/env";

export * from "./quote";

/**
 * Builds the quote route from env and checks it against the official addresses in config.ts.
 * Any mismatch is a configuration error: we never quote on a route we did not verify.
 */
export function resolveQuoteRoute(env: {
  NEXT_PUBLIC_CHAIN_ID?: number;
  USDC_ADDRESS?: string;
  WETH_ADDRESS?: string;
  POOL_FEE?: number;
  QUOTER_V2_ADDRESS?: string;
}): QuoteRoute {
  const config = env.NEXT_PUBLIC_CHAIN_ID === undefined ? undefined : getUniswapConfig(env.NEXT_PUBLIC_CHAIN_ID);
  if (!config) throw new Error(`Unsupported chain for quotes: ${env.NEXT_PUBLIC_CHAIN_ID ?? "unset"}`);

  const same = (a: string | undefined, b: string) => a !== undefined && a.toLowerCase() === b.toLowerCase();
  const mismatched = [
    same(env.USDC_ADDRESS, config.usdc) ? null : "USDC_ADDRESS",
    same(env.WETH_ADDRESS, config.weth) ? null : "WETH_ADDRESS",
    env.POOL_FEE === config.poolFee ? null : "POOL_FEE",
    same(env.QUOTER_V2_ADDRESS, config.quoterV2) ? null : "QUOTER_V2_ADDRESS",
  ].filter(Boolean);
  if (mismatched.length > 0) {
    throw new Error(`Env does not match lib/uniswap/config.ts for chain ${config.chainId}: ${mismatched.join(", ")}`);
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
  if (!/^0x[0-9a-fA-F]{40}$/.test(value)) throw new Error(`Invalid address in lib/uniswap/config.ts: ${value}`);
  return value as `0x${string}`;
}

let provider: QuoteProvider | null = null;

/** Server side only (RPC_URL may hold a provider key). Singleton. USE_MOCKS=true -> mock quotes. */
export function getQuoteProvider(): QuoteProvider {
  if (provider) return provider;
  const env = getServerEnv();
  if (env.USE_MOCKS) {
    provider = createMockQuoteProvider();
    return provider;
  }
  const route = resolveQuoteRoute(env);
  const client = createPublicClient({ transport: http(env.RPC_URL, { timeout: 5_000, retryCount: 1 }) });
  provider = createUniswapQuoteProvider({ client, route });
  return provider;
}

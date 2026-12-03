import type { Address } from "viem";

/**
 * Uniswap v3 route config per network (ARCHITECTURE.md §7.3).
 *
 * Addresses come ONLY from official sources. Never invent or guess them.
 * - Factory, QuoterV2, SwapRouter02: https://developers.uniswap.org/deployments.json
 * - WETH9: https://developers.uniswap.org/docs/protocols/v3/deployments/v3-ethereum-deployments
 *   (Wrapped Native Token Addresses)
 * - USDC: https://developers.circle.com/stablecoins/usdc-contract-addresses (Testnet)
 *
 * Verified on-chain on 2026-12-03 (block ~12264339): code exists at every address, USDC
 * decimals = 6, WETH decimals = 18, and the USDC/WETH fee-500 pool has liquidity.
 * See docs/UNISWAP_NOTES.md.
 *
 * Quote and swap MUST use the same route: same tokens, same poolFee, sqrtPriceLimitX96 = 0.
 */
export type UniswapNetworkConfig = {
  chainId: number;
  name: string;
  usdc: Address;
  weth: Address;
  /** Uniswap v3 fee tier in hundredths of a bip (500 = 0.05%). */
  poolFee: number;
  /** Informational only. The app never needs it to quote or swap. */
  pool: Address;
  factory: Address;
  quoterV2: Address;
  swapRouter02: Address;
  explorerTxUrl: string;
};

export const SEPOLIA_CHAIN_ID = 11155111;

export const UNISWAP_CONFIGS: Record<number, UniswapNetworkConfig> = {
  [SEPOLIA_CHAIN_ID]: {
    chainId: SEPOLIA_CHAIN_ID,
    name: "Ethereum Sepolia",
    usdc: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
    weth: "0xfff9976782d46cc05630d1f6ebab18b2324d6b14",
    poolFee: 500,
    pool: "0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1",
    factory: "0x0227628f3F023bb0B980b67D528571c95c6DaC1c",
    quoterV2: "0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3",
    swapRouter02: "0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E",
    explorerTxUrl: "https://sepolia.etherscan.io/tx/",
  },
};

/** Returns the config for a chain, or undefined for an unsupported chain (caller -> NO_TRADE). */
export function getUniswapConfig(chainId: number): UniswapNetworkConfig | undefined {
  return UNISWAP_CONFIGS[chainId];
}

/**
 * Server-side RPC URL. It holds the provider key, so it is read from RPC_URL and never
 * exposed via NEXT_PUBLIC_.
 */
export function getServerRpcUrl(): string | undefined {
  return process.env.RPC_URL || undefined;
}

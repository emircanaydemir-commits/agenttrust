"use client";

import { type PublicClient, createPublicClient, fallback, http } from "viem";
import { sepolia } from "viem/chains";
import { usePublicClient } from "wagmi";
import { getAlchemyHttpUrl } from "~~/utils/scaffold-eth";

let fallbackSepoliaClient: PublicClient | undefined;

function getFallbackSepoliaClient(): PublicClient {
  if (!fallbackSepoliaClient) {
    const alchemyUrl = getAlchemyHttpUrl(sepolia.id);
    const transports = alchemyUrl ? [http(alchemyUrl), http()] : [http()];
    fallbackSepoliaClient = createPublicClient({
      chain: sepolia,
      transport: fallback(transports),
    });
  }
  return fallbackSepoliaClient;
}

/**
 * Returns a Sepolia PublicClient for ENSv2 resolution.
 * Uses wagmi's configured Sepolia client when Sepolia is active, and falls back to a read-only
 * Sepolia client during local Anvil development so ENS lookups still resolve against Sepolia.
 */
export function useSepoliaEnsClient(): PublicClient {
  const wagmiSepolia = usePublicClient({ chainId: sepolia.id });
  return wagmiSepolia ?? getFallbackSepoliaClient();
}

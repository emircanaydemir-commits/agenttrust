import { sepolia } from "viem/chains";

/** Sepolia Etherscan link for a real tx hash; null for other chains or malformed hashes. */
export function explorerTxUrl(chainId: number, txHash: string | null): string | null {
  if (!txHash || !/^0x[0-9a-fA-F]{64}$/.test(txHash)) return null;
  if (chainId !== sepolia.id) return null;
  return `${sepolia.blockExplorers.default.url}/tx/${txHash}`;
}

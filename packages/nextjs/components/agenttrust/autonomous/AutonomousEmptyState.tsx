"use client";

import { CpuChipIcon } from "@heroicons/react/24/outline";
import { RainbowKitCustomConnectButton } from "~~/components/scaffold-eth";

/**
 * Centred empty-state card shown on /autonomous when no wallet is connected (B4).
 * Replaces duplicate "Connect your wallet" lines and hidden disabled form controls.
 */
export function AutonomousEmptyState() {
  return (
    <section
      aria-label="Connect wallet for autonomous mode"
      className="card border border-base-300 bg-base-100 px-6 py-12 text-center sm:py-16"
    >
      <div className="mx-auto flex max-w-md flex-col items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-secondary-content">
          <CpuChipIcon className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2 className="m-0 text-xl font-semibold">Connect your wallet to set up an agent</h2>
        <p className="m-0 text-base-content/80">
          Connect a Sepolia test wallet to choose your USDC limits, approve the allowance, and authorize an agent under
          TradeVault.
        </p>
        <div className="mt-2 flex justify-center">
          <RainbowKitCustomConnectButton />
        </div>
      </div>
    </section>
  );
}

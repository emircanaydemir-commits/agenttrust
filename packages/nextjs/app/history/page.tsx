"use client";

import { TradeHistory } from "~~/components/agenttrust/history/TradeHistory";

export default function HistoryPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-3xl font-bold">Trade history</h1>
        <p className="mt-2 text-base-content/70">
          Every buy made through TradeVault for your wallet, read directly from Sepolia.
        </p>
      </header>
      <TradeHistory />
    </div>
  );
}

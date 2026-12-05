"use client";

import { useMemo } from "react";
import Link from "next/link";
import { sepolia } from "viem/chains";
import { useAccount, useSwitchChain } from "wagmi";
import { useScaffoldEventHistory } from "~~/hooks/scaffold-eth";
import { TRADE_VAULT_DEPLOY_BLOCK } from "~~/lib/constants";
import { explorerTxUrl } from "~~/lib/explorer";
import { type HistoryRow, type SwapExecutedLog, sortNewestFirst, toHistoryRow } from "~~/lib/history/trade-history";

/**
 * Blocks per eth_getLogs call. Fits the SE2 default Alchemy key and public Sepolia RPCs (tested up to
 * 10,000 blocks); a free-tier personal Alchemy key only allows 10-block ranges.
 */
export const HISTORY_BLOCKS_BATCH_SIZE = 1000;

/**
 * T40: every buy made through TradeVault for the connected wallet, read from Sepolia SwapExecuted events.
 * Never shows simulated or sample data: no data means the empty state.
 */
export function TradeHistory() {
  const { address, isConnected, chain } = useAccount();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const onSepolia = chain?.id === sepolia.id;

  // The hook is marked deprecated because getLogs can overload an RPC on busy chains. Our use is bounded:
  // one contract, one indexed user, Sepolia only, starting at the TradeVault deploy block. An indexer is out of scope.
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  const { data, error, isLoading, isFetchingNewEvent } = useScaffoldEventHistory({
    contractName: "TradeVault",
    eventName: "SwapExecuted",
    fromBlock: TRADE_VAULT_DEPLOY_BLOCK,
    chainId: sepolia.id,
    filters: { user: address },
    blockData: true,
    watch: true,
    enabled: Boolean(isConnected && address && onSepolia),
    blocksBatchSize: HISTORY_BLOCKS_BATCH_SIZE,
  });

  const rows = useMemo<HistoryRow[]>(() => {
    const out: HistoryRow[] = [];
    for (const event of data ?? []) {
      const row = toHistoryRow(event as unknown as SwapExecutedLog, event.blockData?.timestamp ?? 0n);
      if (row) out.push(row);
    }
    return sortNewestFirst(out);
  }, [data]);

  if (!isConnected || !address) {
    return <p className="m-0 text-base-content/80">Connect your wallet to see your trades.</p>;
  }

  if (!onSepolia) {
    return (
      <div role="alert" className="alert alert-warning flex flex-wrap items-center justify-between gap-3">
        <span>Your wallet is on a different network. Switch to Sepolia to see your trades.</span>
        <button
          type="button"
          className="btn btn-sm"
          disabled={isSwitching}
          onClick={() => switchChain({ chainId: sepolia.id })}
        >
          {isSwitching ? "Switching..." : "Switch to Sepolia"}
        </button>
      </div>
    );
  }

  if (error) {
    // Never show the raw error: it can contain the RPC URL.
    return (
      <p role="alert" className="alert alert-error">
        Could not load trades from Sepolia. Try again.
      </p>
    );
  }

  const loading = isLoading || (isFetchingNewEvent && rows.length === 0);
  if (loading) {
    return (
      <div aria-busy="true" aria-label="Loading trades" className="flex flex-col gap-2">
        <div className="flex items-center gap-2 text-sm text-base-content/70">
          <span className="loading loading-spinner loading-sm" />
          Reading trades from Sepolia…
        </div>
        {[0, 1, 2].map(i => (
          <div key={i} className="skeleton h-10 w-full" />
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="m-0">No trades yet.</p>
        <div className="flex flex-wrap gap-2">
          <Link href="/" className="btn btn-sm btn-primary">
            Manual
          </Link>
          <Link href="/autonomous" className="btn btn-sm btn-outline">
            Autonomous
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded border border-base-300">
      <table className="table table-zebra">
        <thead>
          <tr>
            <th>Date</th>
            <th>Mode</th>
            <th className="text-right">Paid (USDC)</th>
            <th className="text-right">Received (WETH)</th>
            <th className="text-right">Price (USDC/ETH)</th>
            <th>Transaction</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => {
            const link = explorerTxUrl(sepolia.id, row.txHash);
            return (
              <tr key={row.txHash}>
                <td className="whitespace-nowrap">{row.at > 0 ? new Date(row.at * 1000).toLocaleString() : "—"}</td>
                <td>
                  <span className={`badge badge-sm ${row.mode === "Autonomous" ? "badge-secondary" : "badge-primary"}`}>
                    {row.mode}
                  </span>
                </td>
                <td className="text-right tabular-nums">{row.usdcIn}</td>
                <td className="text-right tabular-nums">{row.wethOut}</td>
                <td className="text-right tabular-nums">{row.priceUsdcPerEth ?? "—"}</td>
                <td className="whitespace-nowrap">
                  {link ? (
                    <a className="link" href={link} target="_blank" rel="noopener noreferrer">
                      {`${row.txHash.slice(0, 10)}…${row.txHash.slice(-6)}`}
                    </a>
                  ) : (
                    <code>{row.txHash}</code>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

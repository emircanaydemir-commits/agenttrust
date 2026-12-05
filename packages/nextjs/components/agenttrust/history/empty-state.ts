/**
 * T46: copy for the History tab's empty states. Pure, so the wording is tested without rendering.
 * Empty means empty: no sample or placeholder rows are ever shown.
 */
export type HistoryEmptyKind = "no-wallet" | "no-trades";

export interface HistoryEmptyCopy {
  title: string;
  body: string;
  /** What the box offers: the wallet connect button, or links to the two ways of trading. */
  action: "connect" | "trade";
}

export function historyEmptyState(kind: HistoryEmptyKind): HistoryEmptyCopy {
  if (kind === "no-wallet") {
    return {
      title: "Connect your wallet",
      body: "Connect your wallet to see every buy TradeVault made for you on Sepolia.",
      action: "connect",
    };
  }
  return {
    title: "No trades yet",
    body: "Your buys show up here once a Manual or Autonomous trade is confirmed on Sepolia.",
    action: "trade",
  };
}

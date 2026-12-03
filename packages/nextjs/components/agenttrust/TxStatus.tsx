import type { Chain } from "viem";
import type { TradeResult } from "~~/lib/types";

type SubmittedTrade = Pick<TradeResult, "txHash"> & { status: "SUBMITTED" };

const statuses = {
  SUBMITTED: { label: "Submitted", tone: "badge-info", text: "Waiting for network confirmation." },
  CONFIRMED: { label: "Confirmed", tone: "badge-success", text: "The network confirmed the transaction." },
  CONTRACT_REVERTED: { label: "Reverted", tone: "badge-error", text: "The contract reverted the transaction." },
  USER_REJECTED: { label: "User rejected", tone: "badge-warning", text: "The wallet request was declined." },
} as const;

export function TransactionReference({
  txHash,
  chain,
  simulated,
}: {
  txHash?: TradeResult["txHash"];
  chain?: Pick<Chain, "blockExplorers">;
  simulated: boolean;
}) {
  if (!txHash) return null;

  const explorer = chain?.blockExplorers?.default.url;
  const transactionUrl =
    !simulated && explorer && /^https?:\/\//i.test(explorer) ? `${explorer.replace(/\/+$/, "")}/tx/${txHash}` : null;

  return transactionUrl ? (
    <a href={transactionUrl} target="_blank" rel="noreferrer" className="link link-primary">
      View transaction on block explorer
    </a>
  ) : (
    <p className="m-0 break-all text-sm">
      {simulated ? "Simulated transaction" : "Transaction hash"} <code>{txHash}</code>
    </p>
  );
}

export function TxStatus({
  result,
  chain,
  simulated,
}: {
  result: TradeResult | SubmittedTrade;
  chain?: Pick<Chain, "blockExplorers">;
  simulated: boolean;
}) {
  const status = statuses[result.status];

  return (
    <section aria-label="Transaction status" aria-live="polite" className="card border border-base-300 bg-base-100">
      <div className="card-body gap-3 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="card-title">Transaction status</h2>
          <span className={`badge ${status.tone}`}>{status.label}</span>
          {simulated && <span className="badge badge-outline">Simulated</span>}
        </div>
        <p className="m-0">{status.text}</p>
        {result.status === "CONTRACT_REVERTED" && result.revertReason && (
          <p className="m-0 break-words text-sm">{result.revertReason}</p>
        )}
        <TransactionReference txHash={result.txHash} chain={chain} simulated={simulated} />
      </div>
    </section>
  );
}

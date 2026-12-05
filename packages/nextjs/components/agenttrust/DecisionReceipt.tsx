import { type Chain, formatUnits } from "viem";
import { TransactionReference } from "~~/components/agenttrust/TxStatus";
import { PRICE_X6_DECIMALS, USDC_DECIMALS } from "~~/lib/constants";
import { readableReasons } from "~~/lib/explain/reason-label";
import type { AnalysisResult, TradeResult } from "~~/lib/types";

const names = { market: "Market", risk: "Risk", cost: "Cost" };
const voteClasses = { YES: "badge-success", NO: "badge-error", ABSTAIN: "badge-warning" };

export function DecisionReceipt({
  analysis,
  txHash,
  chain,
  simulated,
}: {
  analysis: Pick<AnalysisResult, "conditions" | "agents" | "decision">;
  txHash?: TradeResult["txHash"];
  chain?: Pick<Chain, "blockExplorers">;
  simulated: boolean;
}) {
  const { conditions, agents, decision } = analysis;
  const values = [
    ["Amount", `${formatUnits(BigInt(conditions.amountInUsdc6), USDC_DECIMALS)} USDC`],
    ["Maximum price", `${formatUnits(BigInt(conditions.maxUsdcPerEthX6), PRICE_X6_DECIMALS)} USDC / ETH`],
    ["Risk profile", conditions.riskProfile],
    ["Maximum slippage", `${formatUnits(BigInt(conditions.maxSlippageBps), 2)}%`],
  ];
  const proposed = decision.decision === "PROPOSED";

  return (
    <section aria-label="Decision receipt" className="card border border-base-300 bg-base-100">
      <div className="card-body gap-4 p-5">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="card-title">Decision receipt</h2>
          <span className={`badge ${proposed ? "badge-success" : "badge-error"}`}>{decision.decision}</span>
          {simulated && <span className="badge badge-outline">Simulated</span>}
        </div>
        <dl className="m-0 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {values.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-sm text-base-content/70">{label}</dt>
              <dd className="break-words font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <ul aria-label="Agent votes" className="m-0 flex list-none flex-wrap gap-3 p-0">
          {agents.map(({ agent, vote }) => (
            <li key={agent} className="flex items-center gap-2">
              <span>{names[agent]}</span>
              <span className={`badge ${voteClasses[vote]}`}>{vote}</span>
            </li>
          ))}
        </ul>
        {readableReasons(decision.reasonCodes).length > 0 && (
          <div>
            <p className="m-0 mb-2 text-sm text-base-content/70">Reasons</p>
            <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-sm">
              {readableReasons(decision.reasonCodes).map(text => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </div>
        )}
        <TransactionReference txHash={txHash} chain={chain} simulated={simulated} />
      </div>
    </section>
  );
}

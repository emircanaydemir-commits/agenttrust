"use client";

import { formatUnits, isAddress, zeroAddress } from "viem";
import { useAccount, useChainId } from "wagmi";
import { ApprovalSummary } from "~~/components/agenttrust/ApprovalSummary";
import { RainbowKitCustomConnectButton } from "~~/components/scaffold-eth";
import { useUsdcAllowance } from "~~/hooks/agenttrust/useUsdcAllowance";
import { USDC_DECIMALS } from "~~/lib/constants";
import type { AnalysisResult } from "~~/lib/types";

export function TradeActions({ analysis }: { analysis: AnalysisResult }) {
  const { isConnected, chain } = useAccount();
  const connectedChainId = useChainId();
  const activeChainId = chain?.id ?? connectedChainId;

  const buyParams = analysis.buyParams;
  const minOuts = analysis.minOuts;

  const explicitUsdc =
    analysis.quote?.tokenIn && isAddress(analysis.quote.tokenIn) && analysis.quote.tokenIn !== zeroAddress
      ? analysis.quote.tokenIn
      : undefined;

  const {
    allowance,
    hasEnoughAllowance,
    needsApproval,
    isLoadingAllowance,
    isApproving,
    isWaitingReceipt,
    approveTxHash,
    error: allowanceError,
    approve,
  } = useUsdcAllowance({
    amountIn: buyParams?.amountIn,
    usdcAddress: explicitUsdc,
    chainId: activeChainId,
  });

  if (analysis.decision.decision !== "PROPOSED" || !buyParams || !minOuts) {
    return (
      <p role="status" className="alert alert-warning">
        Trade execution is unavailable because the analysis decision is {analysis.decision.decision}.
      </p>
    );
  }

  const networkName = chain?.name ?? (activeChainId === 31337 ? "Anvil Localhost (31337)" : `Chain ${activeChainId}`);
  const isMockAnalysis = analysis.market?.source === "mock" || analysis.quote?.poolFee === 0;
  const formattedAmount = formatUnits(BigInt(buyParams.amountIn), USDC_DECIMALS);

  return (
    <div className="flex flex-col gap-4">
      <ApprovalSummary buyParams={buyParams} minOuts={minOuts} network={networkName} simulated={isMockAnalysis} />

      <section aria-label="Trade execution" className="card border border-base-300 bg-base-100">
        <div className="card-body gap-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="card-title">Execute trade</h2>
            {isConnected && allowance !== undefined && (
              <span className="text-sm text-base-content/70 tabular-nums">
                Current USDC allowance: {formatUnits(allowance, USDC_DECIMALS)} USDC
              </span>
            )}
          </div>

          {!isConnected ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="m-0 text-sm text-base-content/80">Connect your test wallet to approve USDC and sign.</p>
              <RainbowKitCustomConnectButton />
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {needsApproval && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={isLoadingAllowance || isApproving || isWaitingReceipt}
                  onClick={() => void approve()}
                >
                  {isApproving
                    ? "Confirm approval in wallet..."
                    : isWaitingReceipt
                      ? "Waiting for approval receipt..."
                      : `Approve ${formattedAmount} USDC`}
                </button>
              )}

              {hasEnoughAllowance && (
                <span role="status" className="badge badge-success">
                  USDC allowance ready ({formattedAmount} USDC)
                </span>
              )}
            </div>
          )}

          {approveTxHash && (
            <p className="m-0 break-all text-xs text-base-content/70">
              Approval tx: <code>{approveTxHash}</code>
            </p>
          )}

          {allowanceError && (
            <p role="alert" className="alert alert-error py-2 text-sm">
              {allowanceError}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

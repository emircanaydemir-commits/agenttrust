"use client";

import { type Dispatch, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Address, erc20Abi, formatUnits, isAddress, zeroAddress } from "viem";
import { useAccount, useChainId, usePublicClient, useReadContract } from "wagmi";
import { ApprovalSummary } from "~~/components/agenttrust/ApprovalSummary";
import { DecisionReceipt } from "~~/components/agenttrust/DecisionReceipt";
import { TxStatus } from "~~/components/agenttrust/TxStatus";
import { RainbowKitCustomConnectButton } from "~~/components/scaffold-eth";
import { useExecuteBuy } from "~~/hooks/agenttrust/useExecuteBuy";
import { useUsdcAllowance } from "~~/hooks/agenttrust/useUsdcAllowance";
import { revalidate } from "~~/lib/analysis/revalidate";
import type { RevalidationContext, RevalidationIssue } from "~~/lib/analysis/revalidate";
import { USDC_DECIMALS, WETH_DECIMALS } from "~~/lib/constants";
import { formatContractError } from "~~/lib/contract-errors";
import { sharedAllowanceWarning } from "~~/lib/manual-approval";
import { nowUnixSeconds } from "~~/lib/time";
import type { TradeFlowEvent, TradeFlowState } from "~~/lib/trade-flow/reducer";
import { REVALIDATION_MESSAGES, reanalysisCanFix, tradeView } from "~~/lib/trade-flow/view";
import type { AnalysisResult } from "~~/lib/types";
import { contracts } from "~~/utils/scaffold-eth/contract";

type SimulationState = "idle" | "checking" | "ready" | "rejected";

/** At most this many automatic same-requestId re-analyses in a row before asking the user. */
const MAX_AUTO_REANALYSES = 2;

export interface TradeActionsProps {
  analysis: AnalysisResult;
  /** useTradeFlow() state and dispatch, owned by the page (ARCHITECTURE.md 8.2). */
  flow: { state: TradeFlowState; dispatch: Dispatch<TradeFlowEvent> };
  /** The address the analysis was made for (zero address when it ran without a wallet). */
  analyzedFor: `0x${string}`;
  /** The app's target chain (what the analysis was priced for). */
  expectedChainId: number;
  /** Re-run the analysis. With a requestId it is the same intent (T20); without, a fresh one. */
  onReanalyze: (requestId?: `0x${string}`) => void;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export function TradeActions({ analysis, flow, analyzedFor, expectedChainId, onReanalyze }: TradeActionsProps) {
  const { state, dispatch } = flow;
  const status = state.status;
  const { address: accountAddress, isConnected, chain } = useAccount();
  const connectedChainId = useChainId();
  const activeChainId = chain?.id ?? connectedChainId;
  const publicClient = usePublicClient({ chainId: activeChainId });

  const buyParams = analysis.buyParams;
  const minOuts = analysis.minOuts;
  const tradeVault = contracts?.[activeChainId]?.TradeVault;

  const { data: rawVaultUsdc, isLoading: isLoadingVaultUsdc } = useReadContract({
    address: tradeVault?.address,
    abi: tradeVault?.abi,
    functionName: "USDC",
    chainId: activeChainId,
    query: { enabled: Boolean(tradeVault?.address) },
  });
  const vaultUsdcAddress: Address | undefined =
    typeof rawVaultUsdc === "string" && isAddress(rawVaultUsdc) && rawVaultUsdc !== zeroAddress
      ? (rawVaultUsdc as Address)
      : undefined;

  const quoteTokenIn = analysis.quote?.tokenIn;
  const quoteTokenMismatch = Boolean(
    vaultUsdcAddress &&
    quoteTokenIn &&
    quoteTokenIn !== zeroAddress &&
    quoteTokenIn.toLowerCase() !== vaultUsdcAddress.toLowerCase(),
  );

  const {
    allowance,
    hasEnoughAllowance,
    isLoadingAllowance,
    isApproving,
    isWaitingReceipt,
    approveTxHash,
    error: allowanceError,
    approve,
    refetchAllowance,
  } = useUsdcAllowance({ amountIn: buyParams?.amountIn, usdcAddress: vaultUsdcAddress, chainId: activeChainId });

  // Security finding O1: an agent policy spends from the same USDC allowance this flow approves.
  const { data: rawAgentPolicy } = useReadContract({
    address: tradeVault?.address,
    abi: tradeVault?.abi,
    functionName: "policies",
    args: accountAddress ? [accountAddress] : undefined,
    chainId: activeChainId,
    query: { enabled: Boolean(tradeVault?.address && accountAddress) },
  });

  const {
    step: executeStep,
    isExecuting,
    isPreviewVerified,
    previewMismatch,
    txHash,
    tradeResult,
    error: executeError,
    verifyPreview,
    executeBuy,
    reset: resetExecute,
  } = useExecuteBuy({ chainId: activeChainId });

  const [simState, setSimState] = useState<SimulationState>("idle");
  const [simError, setSimError] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [issues, setIssues] = useState<RevalidationIssue[]>([]);
  const [approvalConfirming, setApprovalConfirming] = useState(false);
  const [approvalFor, setApprovalFor] = useState<string | null>(null); // analysisId the shown approval tx belongs to
  const preflightRunIdRef = useRef(0);
  const reanalysesRef = useRef(0);
  const handledResultRef = useRef<unknown>(null);

  const contractBuyParams = useMemo(() => {
    if (!buyParams) return null;
    return {
      requestId: buyParams.requestId,
      amountIn: BigInt(buyParams.amountIn),
      maxUsdcPerEthX6: BigInt(buyParams.maxUsdcPerEthX6),
      quoteOut: BigInt(buyParams.quoteOut),
      maxSlippageBps: buyParams.maxSlippageBps,
      deadline: BigInt(buyParams.deadline),
    } as const;
  }, [buyParams]);

  const revalidationContext = useCallback(
    (): RevalidationContext => ({
      account: accountAddress as `0x${string}` | undefined,
      analyzedFor,
      chainId: activeChainId,
      expectedChainId,
      now: nowUnixSeconds(),
    }),
    [accountAddress, analyzedFor, activeChainId, expectedChainId],
  );

  /** previewMinOut parity + simulateContract(executeBuy). Returns true when the trade may be signed. */
  const runPreflightGuards = useCallback(async (): Promise<boolean> => {
    const runId = ++preflightRunIdRef.current;
    if (
      !isConnected ||
      !accountAddress ||
      !vaultUsdcAddress ||
      quoteTokenMismatch ||
      !hasEnoughAllowance ||
      !buyParams ||
      !minOuts ||
      !contractBuyParams ||
      !publicClient ||
      !tradeVault
    ) {
      setSimState("idle");
      return false;
    }
    setSimState("checking");
    setSimError(null);
    setPreviewError(null);

    const preview = await verifyPreview(buyParams, minOuts);
    if (preflightRunIdRef.current !== runId) return false;
    if (!preview.matches) {
      setPreviewError(preview.error ?? "On-chain previewMinOut does not match the approval summary.");
      setSimState("rejected");
      return false;
    }
    try {
      await publicClient.simulateContract({
        account: accountAddress,
        address: tradeVault.address,
        abi: tradeVault.abi,
        functionName: "executeBuy",
        args: [contractBuyParams],
      });
      if (preflightRunIdRef.current !== runId) return false;
      setSimState("ready");
      return true;
    } catch (err) {
      if (preflightRunIdRef.current !== runId) return false;
      setSimError(`Simulation rejected: ${formatContractError(err)}`);
      setSimState("rejected");
      return false;
    }
  }, [
    isConnected,
    accountAddress,
    vaultUsdcAddress,
    quoteTokenMismatch,
    hasEnoughAllowance,
    buyParams,
    minOuts,
    contractBuyParams,
    publicClient,
    tradeVault,
    verifyPreview,
  ]);

  // New analysis: clear the previous execution.
  useEffect(() => {
    resetExecute();
    setSimState("idle");
    setSimError(null);
    setPreviewError(null);
    setIssues([]);
    handledResultRef.current = null;
  }, [analysis.analysisId, resetExecute]);

  // PROPOSED -> APPROVAL_REQUIRED | REVALIDATING, once the allowance is known (market warning ack is checked by the reducer).
  useEffect(() => {
    if (status !== "PROPOSED" || !isConnected || !vaultUsdcAddress || isLoadingAllowance || allowance === undefined) {
      return;
    }
    dispatch({ type: "CONTINUE", allowanceEnough: hasEnoughAllowance });
  }, [status, isConnected, vaultUsdcAddress, isLoadingAllowance, allowance, hasEnoughAllowance, dispatch]);

  // REVALIDATING: T20 checks, then previewMinOut + simulation. Re-runs when the wallet's account or chain changes.
  useEffect(() => {
    if (status !== "REVALIDATING") return;
    let cancelled = false;
    const check = revalidate(analysis, revalidationContext());
    if (!check.ok) {
      setIssues(check.issues);
      if (reanalysisCanFix(check.issues, Boolean(accountAddress)) && reanalysesRef.current < MAX_AUTO_REANALYSES) {
        reanalysesRef.current += 1;
        dispatch({ type: "REVALIDATION_NEEDS_REANALYSIS" });
        onReanalyze(analysis.requestId);
      }
      return;
    }
    setIssues([]);
    void runPreflightGuards().then(ok => {
      if (cancelled || !ok) return;
      reanalysesRef.current = 0;
      dispatch({ type: "REVALIDATION_OK" });
    });
    return () => {
      cancelled = true;
      preflightRunIdRef.current += 1;
    };
  }, [status, analysis, revalidationContext, accountAddress, runPreflightGuards, dispatch, onReanalyze]);

  // Wallet -> reducer: submitted, confirmed, reverted, rejected.
  useEffect(() => {
    if (executeStep === "pending_receipt" && txHash && status === "AWAITING_SIGNATURE") {
      dispatch({ type: "TX_SUBMITTED", hash: txHash });
    }
  }, [executeStep, txHash, status, dispatch]);

  useEffect(() => {
    if (!tradeResult || handledResultRef.current === tradeResult) return;
    handledResultRef.current = tradeResult;
    if (tradeResult.status === "USER_REJECTED") {
      dispatch({ type: "SIGNATURE_REJECTED" });
      return;
    }
    if (!tradeResult.txHash) {
      // Rejected before sending (preview or simulation): nothing on-chain, stay ready to re-check.
      setSimState("rejected");
      setSimError(tradeResult.revertReason ?? "The trade could not be sent.");
      return;
    }
    if (status === "AWAITING_SIGNATURE") dispatch({ type: "TX_SUBMITTED", hash: tradeResult.txHash });
    if (tradeResult.status === "CONFIRMED") {
      dispatch({ type: "TX_CONFIRMED", result: tradeResult });
      void refetchAllowance();
    } else {
      dispatch({ type: "TX_REVERTED", reason: tradeResult.revertReason ?? "Transaction reverted on-chain." });
    }
  }, [tradeResult, status, dispatch, refetchAllowance]);

  // Live guard while waiting for a signature: block signing if the wallet, chain or data changed.
  const liveCheck =
    status === "AWAITING_SIGNATURE" ? revalidate(analysis, revalidationContext()) : { ok: true as const };

  if (analysis.decision.decision !== "PROPOSED" || !buyParams || !minOuts) {
    return (
      <p role="status" className="alert alert-warning">
        Trade execution is unavailable because the analysis decision is {analysis.decision.decision}.
      </p>
    );
  }

  const busy = isApproving || isWaitingReceipt || approvalConfirming || isExecuting || simState === "checking";
  const view = tradeView(status, {
    connected: isConnected,
    quoteTokenMismatch,
    previewVerified: isPreviewVerified && !previewMismatch,
    simulationReady: simState === "ready",
    busy,
  });
  const signEnabled = view.signEnabled && liveCheck.ok;
  const liveIssues = liveCheck.ok ? [] : liveCheck.issues;
  const shownIssues = status === "REVALIDATING" ? issues : liveIssues;

  const networkName = chain?.name ?? (activeChainId === 31337 ? "Anvil Localhost (31337)" : `Chain ${activeChainId}`);
  const isMockAnalysis =
    analysis.market?.source === "mock" ||
    analysis.quote?.poolFee === 0 ||
    Boolean(analysis.quote?.quoteId?.startsWith("mock-"));
  const formattedAmount = formatUnits(BigInt(buyParams.amountIn), USDC_DECIMALS);
  const agentPolicy = Array.isArray(rawAgentPolicy) ? (rawAgentPolicy as readonly unknown[]) : undefined;
  const sharedAllowanceNote = sharedAllowanceWarning({
    policyAgent: typeof agentPolicy?.[0] === "string" ? agentPolicy[0] : undefined,
    validUntil: typeof agentPolicy?.[5] === "bigint" ? agentPolicy[5] : undefined,
    // Analysis time keeps render pure; a policy that expires minutes later only makes the note stale.
    now: analysis.createdAtUnixSeconds,
    allowance,
    amountIn: BigInt(buyParams.amountIn),
  });

  const handleApprove = async () => {
    const res = await approve();
    if (res.txHash) setApprovalFor(analysis.analysisId);
    if (!res.approved || !publicClient || !accountAddress || !vaultUsdcAddress || !tradeVault) return;
    // Public RPCs can lag one block behind the receipt: retry the read until the new allowance shows up.
    setApprovalConfirming(true);
    try {
      const required = BigInt(buyParams.amountIn);
      for (let attempt = 0; attempt < 6; attempt++) {
        const current = await publicClient.readContract({
          address: vaultUsdcAddress,
          abi: erc20Abi,
          functionName: "allowance",
          args: [accountAddress, tradeVault.address],
        });
        if (current >= required) break;
        await sleep(1_000);
      }
      await refetchAllowance();
      dispatch({ type: "APPROVAL_CONFIRMED" });
    } finally {
      setApprovalConfirming(false);
    }
  };

  const handleExecuteBuy = async () => {
    // Final T20 check right before the wallet prompt.
    const check = revalidate(analysis, revalidationContext());
    if (!check.ok) {
      setIssues(check.issues);
      return;
    }
    await executeBuy(buyParams, minOuts);
  };

  const handleReanalyze = () => {
    reanalysesRef.current = 0;
    if (status === "QUOTE_EXPIRED") {
      dispatch({ type: "ANALYZE_REQUESTED" }); // keeps the requestId: same intent
      onReanalyze(analysis.requestId);
      return;
    }
    dispatch({ type: "RESET" });
    onReanalyze(status === "USER_REJECTED" ? analysis.requestId : undefined);
  };

  const signButtonLabel =
    executeStep === "previewing"
      ? "Verifying previewMinOut..."
      : executeStep === "simulating"
        ? "Simulating swap..."
        : executeStep === "awaiting_signature"
          ? "Confirm swap in wallet..."
          : executeStep === "pending_receipt" || status === "SUBMITTED"
            ? "Waiting for confirmation..."
            : simState === "checking" || (status === "REVALIDATING" && simState !== "rejected" && issues.length === 0)
              ? "Re-checking before signing..."
              : status === "REVALIDATING"
                ? "Signing blocked (see below)"
                : "Sign trade";

  const displayTxResult =
    status === "SUBMITTED" && (state.txHash ?? txHash)
      ? { status: "SUBMITTED" as const, txHash: (state.txHash ?? txHash)! }
      : tradeResult;

  return (
    <div className="flex flex-col gap-4">
      <ApprovalSummary buyParams={buyParams} minOuts={minOuts} network={networkName} simulated={isMockAnalysis} />

      <section aria-label="Trade execution" className="card border border-base-300 bg-base-100">
        <div className="card-body gap-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="card-title">Execute trade</h2>
            <span className="badge badge-outline" title="Trade flow state">
              {status}
            </span>
          </div>
          {isConnected && vaultUsdcAddress && allowance !== undefined && (
            <span className="text-sm text-base-content/70 tabular-nums">
              Current USDC allowance: {formatUnits(allowance, USDC_DECIMALS)} USDC
            </span>
          )}

          {!isConnected ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="m-0 text-sm text-base-content/80">Connect your test wallet to approve USDC and sign.</p>
              <RainbowKitCustomConnectButton />
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              {status === "PROPOSED" && state.analysis?.decision.marketWarning && !state.marketWarningAcknowledged && (
                <p role="status" className="m-0 text-sm text-warning">
                  Confirm the market warning above to continue.
                </p>
              )}
              {status === "ANALYZING" && (
                <p role="status" className="m-0 text-sm">
                  Analyzing again with the same request…
                </p>
              )}

              {(view.showApprove || view.showSign) && sharedAllowanceNote && (
                <p role="note" className="alert alert-warning m-0 w-full text-sm">
                  {sharedAllowanceNote}
                </p>
              )}

              {view.showApprove && (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!view.approveEnabled || !vaultUsdcAddress || isLoadingVaultUsdc}
                  onClick={() => void handleApprove()}
                >
                  {isLoadingVaultUsdc
                    ? "Loading vault USDC..."
                    : isApproving
                      ? "Confirm approval in wallet..."
                      : isWaitingReceipt || approvalConfirming
                        ? "Waiting for approval receipt..."
                        : `Approve ${formattedAmount} USDC`}
                </button>
              )}

              {view.showSign && (
                <>
                  {hasEnoughAllowance && (
                    <span role="status" className="badge badge-success">
                      USDC allowance ready ({formattedAmount} USDC)
                    </span>
                  )}
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!signEnabled}
                    onClick={() => void handleExecuteBuy()}
                  >
                    {signButtonLabel}
                  </button>
                  {status === "AWAITING_SIGNATURE" && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={!view.recheckEnabled}
                      onClick={() => void runPreflightGuards()}
                    >
                      Re-check simulation
                    </button>
                  )}
                </>
              )}

              {view.showReanalyze && (
                <button type="button" className="btn btn-outline" onClick={handleReanalyze}>
                  {status === "QUOTE_EXPIRED" ? "Analyze again" : "Start a new analysis"}
                </button>
              )}
            </div>
          )}

          {status === "QUOTE_EXPIRED" && (
            <p role="alert" className="alert alert-warning py-2 text-sm">
              The quote expired. Every action is disabled; analyze again to get a fresh quote.
            </p>
          )}

          {shownIssues.length > 0 && (
            <div role="alert" className="alert alert-warning flex-col items-start py-2 text-sm">
              <span>Re-check before signing:</span>
              <ul className="m-0 list-disc pl-5">
                {shownIssues.map(issue => (
                  <li key={issue}>{REVALIDATION_MESSAGES[issue]}</li>
                ))}
              </ul>
              {shownIssues.includes("CHAIN_MISMATCH") && <span>Switch your wallet to chain {expectedChainId}.</span>}
            </div>
          )}

          {quoteTokenMismatch && (
            <p role="alert" className="alert alert-error py-2 text-sm">
              Quote token does not match the vault&apos;s USDC
            </p>
          )}

          {signEnabled && (
            <p role="status" className="m-0 text-xs text-success">
              On-chain previewMinOut matches approval summary and simulateContract succeeded.
            </p>
          )}

          {status === "CONFIRMED" && state.tradeResult?.amountOutWethWei && (
            <p role="status" className="m-0 text-sm font-medium text-success tabular-nums">
              Received {formatUnits(BigInt(state.tradeResult.amountOutWethWei), WETH_DECIMALS)} WETH
            </p>
          )}

          {approveTxHash && approvalFor === analysis.analysisId && (
            <p className="m-0 break-all text-xs text-base-content/70">
              Approval tx: <code>{approveTxHash}</code>
            </p>
          )}

          {allowanceError && (
            <p role="alert" className="alert alert-error py-2 text-sm">
              {allowanceError}
            </p>
          )}
          {previewError && (
            <p role="alert" className="alert alert-error py-2 text-sm">
              {previewError}
            </p>
          )}
          {simError && (
            <p role="alert" className="alert alert-error py-2 text-sm">
              {simError}
            </p>
          )}
          {executeError && executeError !== simError && (
            <p role="alert" className="alert alert-error py-2 text-sm">
              {executeError}
            </p>
          )}
        </div>
      </section>

      {displayTxResult && <TxStatus result={displayTxResult} chain={chain} simulated={false} />}

      {state.tradeResult && (
        <DecisionReceipt analysis={analysis} txHash={state.tradeResult.txHash} chain={chain} simulated={false} />
      )}
    </div>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { isAddress, zeroAddress } from "viem";
import { sepolia } from "viem/chains";
import { useAccount } from "wagmi";
import { AgentCard } from "~~/components/agenttrust/AgentCard";
import { ConditionsForm } from "~~/components/agenttrust/ConditionsForm";
import { DecisionPanel } from "~~/components/agenttrust/DecisionPanel";
import { PricePanel } from "~~/components/agenttrust/PricePanel";
import { TradeActions } from "~~/components/agenttrust/TradeActions";
import { type AnalysisServerInfo, useAnalysis } from "~~/hooks/agenttrust/useAnalysis";
import { useTradeFlow } from "~~/hooks/agenttrust/useTradeFlow";
import { analysisScenarios, defaultConditions } from "~~/lib/mock/analysis-fixtures";
import { nowUnixSeconds } from "~~/lib/time";
import { type SimulatedRun, resolveTradeAnalyzedFor, runSimulatedAnalysis } from "~~/lib/trade-flow/view";
import type { UserConditions } from "~~/lib/types";
import scaffoldConfig from "~~/scaffold.config";

type Scenario = (typeof analysisScenarios)[number]["id"];
type Source = "live" | Scenario;

const manualSteps = ["Set your conditions", "Three agents vote", "You approve and sign"];

function sourceLine(source: Source, server: AnalysisServerInfo | null, serverError: string | null): string {
  if (source !== "live") return "Simulated scenario from local fixtures. Nothing here comes from a live source.";
  if (serverError) return "The analysis server is not reachable or not configured.";
  if (!server) return "Connecting to the analysis server…";
  if (server.useMocks) return "Server analysis with simulated data (USE_MOCKS=true). Prices are not real.";
  const network = server.chainId === sepolia.id ? "Sepolia test network" : `chain ${server.chainId}`;
  return `Live prices from CoinGecko and Uniswap v3 (${network}).`;
}

const Home = () => {
  const { address } = useAccount();
  const { server, serverError, state, analyze: analyzeLive, reset } = useAnalysis();
  const [source, setSource] = useState<Source>("live");
  const [conditions, setConditions] = useState<UserConditions>(defaultConditions);
  const [simulated, setSimulated] = useState<SimulatedRun | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [continued, setContinued] = useState(false);
  const [notice, setNotice] = useState("");

  const result = source === "live" ? state.result : (simulated?.analysis ?? null);
  const loading = source === "live" && state.status === "loading";

  // ── T21b: trade flow (ARCHITECTURE.md 8.2). The page owns the state machine; TradeActions drives it. ──
  const flow = useTradeFlow();
  const { dispatch: flowDispatch, state: flowState } = flow;
  const voting = loading || flowState.status === "ANALYZING";
  const activeStep = voting ? 2 : result?.decision.decision === "PROPOSED" ? 3 : result ? 2 : 1;
  const [analyzedFor, setAnalyzedFor] = useState<`0x${string}`>(zeroAddress);
  const expectedChainId =
    source === "live" && server ? server.chainId : (scaffoldConfig.targetNetworks[0]?.id ?? 31337);

  // Feed each new analysis into the state machine. A same-requestId re-analysis continues the flow.
  useEffect(() => {
    if (!result) return;
    if (flowState.analysis?.analysisId === result.analysisId) return;
    const continuing =
      flowState.status === "ANALYZING" && (flowState.requestId === null || flowState.requestId === result.requestId);
    if (!continuing) {
      flowDispatch({ type: "RESET" });
      flowDispatch({ type: "ANALYZE_REQUESTED" });
    }
    flowDispatch({ type: "ANALYSIS_SUCCEEDED", result });
    // A new market warning must be confirmed again (8.2).
    if (result.decision.marketWarning) setAcknowledged(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result?.analysisId]);

  useEffect(() => {
    if (source === "live" && state.status === "error") flowDispatch({ type: "ANALYSIS_FAILED", error: state.message });
  }, [source, state, flowDispatch]);

  const reanalyze = useCallback(
    (requestId?: `0x${string}`) => {
      const user = address && isAddress(address) ? (address as `0x${string}`) : zeroAddress;
      setAnalyzedFor(user);
      if (source !== "live") {
        setSimulated(runSimulatedAnalysis(source, conditions, address, nowUnixSeconds()));
        return;
      }
      void analyzeLive(conditions, { userAddress: user, ...(requestId ? { requestId } : {}) });
    },
    [address, source, conditions, analyzeLive],
  );

  function acknowledge(value: boolean) {
    setAcknowledged(value);
    flowDispatch({ type: "MARKET_WARNING_ACKNOWLEDGED", acknowledged: value });
  }

  function clearApproval() {
    setAcknowledged(false);
    setContinued(false);
  }

  async function analyze(next: UserConditions) {
    setConditions(next);
    clearApproval();
    setNotice("");
    if (source !== "live") {
      setSimulated(runSimulatedAnalysis(source, next, address, nowUnixSeconds()));
      return;
    }
    // Analysis is read-only and does not depend on the address (TradeVault uses msg.sender), so it can run
    // before a wallet is connected. Signing still needs the wallet, and T20 re-analyses when the account changes.
    const connected = address && isAddress(address) ? (address as `0x${string}`) : null;
    if (!connected) setNotice("Analysis only. Connect your wallet to approve and sign a trade.");
    setAnalyzedFor(connected ?? zeroAddress); // T21b: revalidate compares the signer with this address
    await analyzeLive(next, { userAddress: connected ?? zeroAddress });
  }

  function changeSource(next: Source) {
    setSource(next);
    clearApproval();
    setNotice("");
    if (next === "live") {
      reset();
      return;
    }
    setSimulated(runSimulatedAnalysis(next, conditions, address, nowUnixSeconds()));
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">AgentTrust</h1>
          <p className="mt-2 text-base-content/70">{sourceLine(source, server, serverError)}</p>
        </div>
        <label className="form-control gap-1">
          <span className="text-sm font-medium">Data source</span>
          <select
            className="select select-bordered"
            value={source}
            onChange={event => {
              const value = event.currentTarget.value;
              if (value === "live") return changeSource("live");
              const selected = analysisScenarios.find(item => item.id === value);
              if (selected) changeSource(selected.id);
            }}
          >
            <option value="live">Live analysis</option>
            {analysisScenarios.map(item => (
              <option key={item.id} value={item.id}>
                Simulated: {item.label}
              </option>
            ))}
          </select>
        </label>
      </header>

      <ol aria-label="Manual trade steps" className="m-0 grid list-none grid-cols-3 gap-2 p-0">
        {manualSteps.map((step, index) => {
          const current = activeStep === index + 1;
          return (
            <li
              key={step}
              aria-current={current ? "step" : undefined}
              className={`flex items-start gap-2 rounded-lg border p-2 text-sm sm:items-center sm:p-3 ${
                current ? "border-primary bg-primary text-primary-content font-semibold" : "border-base-300 bg-base-100"
              }`}
            >
              <span className="shrink-0 font-semibold">{index + 1}</span>
              <span>{step}</span>
            </li>
          );
        })}
      </ol>

      <ConditionsForm initial={defaultConditions} onAnalyze={next => void analyze(next)} busy={loading} />

      {notice && (
        <div role="alert" className="alert alert-info">
          <span>{notice}</span>
        </div>
      )}
      {source === "live" && state.status === "error" && (
        <div role="alert" className="alert alert-error flex-col items-start">
          <span>{state.message}</span>
          {state.issues.length > 0 && (
            <ul className="m-0 list-disc pl-5 text-sm">
              {state.issues.map(issue => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {result ? (
        <div className={`flex flex-col gap-5 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          <PricePanel market={result.market} quote={result.quote} />
          <section className="grid gap-4 md:grid-cols-3" aria-label="Agent votes">
            {result.agents.map(agent => (
              <AgentCard key={agent.agent} result={agent} />
            ))}
          </section>
          <DecisionPanel
            result={result}
            acknowledged={acknowledged}
            onAcknowledge={acknowledge}
            onContinue={() => setContinued(true)}
          />
          {continued && (
            <TradeActions
              analysis={result}
              flow={flow}
              analyzedFor={resolveTradeAnalyzedFor(source, analyzedFor, simulated)}
              expectedChainId={expectedChainId}
              onReanalyze={reanalyze}
            />
          )}
        </div>
      ) : (
        <section className="card border border-dashed border-base-300 bg-base-100" aria-live="polite">
          <div className="card-body p-5 text-base-content/70">
            {loading
              ? "Fetching market data and a Uniswap quote…"
              : "Set your conditions and press Analyze to see the agents' votes and the decision."}
          </div>
        </section>
      )}
    </div>
  );
};

export default Home;

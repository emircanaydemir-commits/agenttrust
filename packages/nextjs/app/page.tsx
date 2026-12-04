"use client";

import { useState } from "react";
import { isAddress, zeroAddress } from "viem";
import { useAccount } from "wagmi";
import { AgentCard } from "~~/components/agenttrust/AgentCard";
import { ConditionsForm } from "~~/components/agenttrust/ConditionsForm";
import { DecisionPanel } from "~~/components/agenttrust/DecisionPanel";
import { PricePanel } from "~~/components/agenttrust/PricePanel";
import { TradeActions } from "~~/components/agenttrust/TradeActions";
import { type AnalysisServerInfo, useAnalysis } from "~~/hooks/agenttrust/useAnalysis";
import { analysisScenarios, defaultConditions, mockAnalysis } from "~~/lib/mock/analysis-fixtures";
import { nowUnixSeconds } from "~~/lib/time";
import type { AnalysisResult, UserConditions } from "~~/lib/types";

type Scenario = (typeof analysisScenarios)[number]["id"];
type Source = "live" | Scenario;

function sourceLine(source: Source, server: AnalysisServerInfo | null, serverError: string | null): string {
  if (source !== "live") return "Simulated scenario from local fixtures. Nothing here comes from a live source.";
  if (serverError) return "The analysis server is not reachable or not configured.";
  if (!server) return "Connecting to the analysis server…";
  if (server.useMocks) return "Server analysis with simulated data (USE_MOCKS=true). Prices are not real.";
  const market = server.marketDataProvider === "coingecko" ? "CoinGecko" : server.marketDataProvider;
  return `Live analysis: market data from ${market}, quote from Uniswap v3 QuoterV2 (chain ${server.chainId}).`;
}

const Home = () => {
  const { address } = useAccount();
  const { server, serverError, state, analyze: analyzeLive, reset } = useAnalysis();
  const [source, setSource] = useState<Source>("live");
  const [conditions, setConditions] = useState<UserConditions>(defaultConditions);
  const [simulated, setSimulated] = useState<AnalysisResult | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [continued, setContinued] = useState(false);
  const [notice, setNotice] = useState("");

  const result = source === "live" ? state.result : simulated;
  const loading = source === "live" && state.status === "loading";

  function clearApproval() {
    setAcknowledged(false);
    setContinued(false);
  }

  async function analyze(next: UserConditions) {
    setConditions(next);
    clearApproval();
    setNotice("");
    if (source !== "live") {
      setSimulated(mockAnalysis(source, next, nowUnixSeconds()));
      return;
    }
    // Analysis is read-only and does not depend on the address (TradeVault uses msg.sender), so it can run
    // before a wallet is connected. Signing still needs the wallet, and T20 re-analyses when the account changes.
    const connected = address && isAddress(address) ? (address as `0x${string}`) : null;
    if (!connected) setNotice("Analysis only. Connect your wallet to approve and sign a trade.");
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
    setSimulated(mockAnalysis(next, conditions, nowUnixSeconds()));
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
            onAcknowledge={setAcknowledged}
            onContinue={() => setContinued(true)}
          />
          {continued && !loading && <TradeActions analysis={result} />}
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

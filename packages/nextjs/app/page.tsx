"use client";

import { useState } from "react";
import { AgentCard } from "~~/components/agenttrust/AgentCard";
import { ConditionsForm } from "~~/components/agenttrust/ConditionsForm";
import { DecisionPanel } from "~~/components/agenttrust/DecisionPanel";
import { PricePanel } from "~~/components/agenttrust/PricePanel";
import { analysisFixtures, analysisScenarios, defaultConditions, mockAnalysis } from "~~/lib/mock/analysis-fixtures";
import { nowUnixSeconds } from "~~/lib/time";
import type { UserConditions } from "~~/lib/types";

const Home = () => {
  const [scenario, setScenario] = useState<(typeof analysisScenarios)[number]["id"]>("proposed");
  const [result, setResult] = useState(analysisFixtures[0]);
  const [acknowledged, setAcknowledged] = useState(false);
  const [continued, setContinued] = useState(false);

  function analyze(conditions: UserConditions, nextScenario = scenario) {
    setResult(mockAnalysis(nextScenario, conditions, nowUnixSeconds()));
    setAcknowledged(false);
    setContinued(false);
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl font-bold tracking-tight">AgentTrust</h1>
          <p className="mt-2 text-base-content/70">Simulated analysis. No transaction will be sent.</p>
        </div>
        <label className="form-control gap-1">
          <span className="text-sm font-medium">Demo scenario</span>
          <select
            className="select select-bordered"
            value={scenario}
            onChange={event => {
              const selected = analysisScenarios.find(item => item.id === event.currentTarget.value);
              if (!selected) return;
              setScenario(selected.id);
              analyze(result.conditions, selected.id);
            }}
          >
            {analysisScenarios.map(item => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </header>
      <ConditionsForm initial={defaultConditions} onAnalyze={analyze} />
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
      {continued && (
        <p role="status" className="alert alert-info">
          Analysis accepted. Signing will be available in the transaction flow.
        </p>
      )}
    </div>
  );
};

export default Home;

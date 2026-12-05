import { getAddress } from "viem";
import { PRICE_X6_DECIMALS, USDC_DECIMALS } from "~~/lib/constants";
import { formatBps, formatDecimal } from "~~/lib/format";
import type { GuardrailPolicy, Scenario, ScenarioResult } from "~~/lib/guardrails/scenarios";

function exactDecimal(value: bigint, decimals: number) {
  const [whole, fraction = ""] = formatDecimal(value, decimals, decimals).split(".");
  return `${whole}.${fraction.padEnd(2, "0")}`;
}

const usdc = (value: bigint) => `${exactDecimal(value, USDC_DECIMALS)} USDC`;
const price = (value: bigint) => `${exactDecimal(value, PRICE_X6_DECIMALS)} USDC/ETH`;

export function scenarioDetails(
  scenario: Scenario,
  policy: GuardrailPolicy,
  remaining: bigint,
  result?: ScenarioResult,
  accepted?: boolean,
) {
  const { sender, params } = scenario;
  const checks = {
    stranger: {
      label: "Who can trade",
      value: getAddress(sender),
      limit: getAddress(policy.agent),
      ok: sender.toLowerCase() === policy.agent.toLowerCase(),
    },
    "per-trade": {
      label: "Per-trade limit",
      value: usdc(params.amountIn),
      limit: usdc(policy.maxAmountPerTrade),
      ok: params.amountIn <= policy.maxAmountPerTrade,
    },
    price: {
      label: "Max price",
      value: price(params.maxUsdcPerEthX6),
      limit: price(policy.maxUsdcPerEthX6),
      ok: params.maxUsdcPerEthX6 <= policy.maxUsdcPerEthX6,
    },
    slippage: {
      label: "Max slippage",
      value: formatBps(params.maxSlippageBps),
      limit: formatBps(policy.maxSlippageBps),
      ok: params.maxSlippageBps <= policy.maxSlippageBps,
    },
    daily: {
      label: "Daily limit",
      value: usdc(params.amountIn),
      limit: usdc(remaining),
      ok: params.amountIn <= remaining,
    },
  };
  const target = scenario.id === "allowed" ? null : checks[scenario.id];

  return {
    rule: target?.label ?? "Inside every limit",
    tried: target?.value ?? `${usdc(params.amountIn)} at up to ${price(params.maxUsdcPerEthX6)}`,
    limit: target?.limit ?? "All policy limits apply",
    otherChecks: Object.values(checks).filter(check => check !== target),
    contractAnswer: scenario.skip
      ? "Skipped"
      : (result?.errorName ?? (accepted || result?.status === "allowed" ? "Accepted" : "No contract error returned")),
  };
}

import { formatUnits } from "viem";
import { PRICE_X6_DECIMALS, USDC_DECIMALS } from "~~/lib/constants";
import type { GuardrailPolicy, Scenario, ScenarioId, ScenarioResult } from "~~/lib/guardrails/scenarios";
import { quotedUsdcPerEthX6 } from "~~/lib/pricing/math";

/**
 * T54 "Show details": what each guardrail scenario tried, against which limit, and what TradeVault answered.
 * Pure and display-only. Every number comes from the policy read for the run and the params that were
 * actually simulated; nothing here changes a scenario or the simulation.
 */

export type RuleId = "who" | "per-trade" | "price" | "slippage" | "daily";

export interface DetailCheck {
  rule: RuleId;
  label: string;
  /** Value the scenario sent, formatted. */
  value: string;
  /** Matching policy limit, formatted. */
  limit: string;
  ok: boolean;
  /** Set when the value is over its limit too but TradeVault stops earlier (the rule this scenario tests). */
  note?: string;
}

export interface ScenarioDetails {
  /** "Rule checked" heading. */
  rule: string;
  /** One line: what the agent tried. */
  tried: string;
  /** One line: the limit it was checked against. */
  limit: string;
  /** The rules this scenario keeps, each with its value and limit. */
  otherChecks: DetailCheck[];
  /** Error name, "Accepted", or null before the simulation answered. */
  contractAnswer: string | null;
  /** Where the answer comes from. */
  source: "TradeVault.executeBuyFor";
}

export interface DetailsContext {
  /** USDC (6 decimals) left in today's budget when the run started. */
  remainingToday: bigint;
  /** Live quote used for the allowed trade, when there was one. */
  quoteOut?: bigint;
  /** Verified ENS name of the agent, when known. */
  agentName?: string | null;
}

const RULE_LABEL: Record<RuleId, string> = {
  who: "Who can trade",
  "per-trade": "Per-trade limit",
  price: "Max price",
  slippage: "Max slippage",
  daily: "Daily limit",
};

const SCENARIO_RULE: Record<ScenarioId, RuleId | null> = {
  stranger: "who",
  "per-trade": "per-trade",
  price: "price",
  slippage: "slippage",
  daily: "daily",
  allowed: null,
};

/** TradeVault.executeBuyFor checks in this order; a later check is never reached once one fails. */
const CONTRACT_ORDER: RuleId[] = ["who", "per-trade", "price", "slippage", "daily"];

const groupThousands = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** Fixed decimals, cut not rounded, with thousands separators: 2_000_000n, 6, 2 -> "2.00". */
export function fixedDecimal(value: bigint, decimals: number, places: number): string {
  const [whole, fraction = ""] = formatUnits(value, decimals).split(".");
  const cut = places > 0 ? `.${fraction.padEnd(places, "0").slice(0, places)}` : "";
  return `${groupThousands(whole)}${cut}`;
}

/** Shortest decimals (2 at least, up to all) that keep two different values from looking equal. */
function distinctPair(a: bigint, b: bigint, decimals: number, minPlaces: number): [string, string] {
  for (let places = minPlaces; places <= decimals; places++) {
    const pair: [string, string] = [fixedDecimal(a, decimals, places), fixedDecimal(b, decimals, places)];
    if (a === b || pair[0] !== pair[1]) return pair;
  }
  return [fixedDecimal(a, decimals, decimals), fixedDecimal(b, decimals, decimals)];
}

/** USDC with 2 decimals ("2.00 USDC"); more only when needed to tell the two values apart. */
export function usdcPair(a: bigint, b: bigint): [string, string] {
  const [x, y] = distinctPair(a, b, USDC_DECIMALS, 2);
  return [`${x} USDC`, `${y} USDC`];
}

/** Price with thousands separators ("49,500 USDC/ETH"); decimals only when the two values differ below 1. */
export function pricePair(a: bigint, b: bigint): [string, string] {
  const [x, y] = distinctPair(a, b, PRICE_X6_DECIMALS, 0);
  return [`${x} USDC/ETH`, `${y} USDC/ETH`];
}

/** Basis points as a percent with 2 decimals: 100 -> "1.00%". Exact for integer bps. */
export function percentFromBps(bps: number): string {
  return `${fixedDecimal(BigInt(bps), 2, 2)}%`;
}

export function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

function checkFor(rule: RuleId, scenario: Scenario, policy: GuardrailPolicy, ctx: DetailsContext): DetailCheck {
  const p = scenario.params;
  switch (rule) {
    case "who":
      return {
        rule,
        label: RULE_LABEL[rule],
        value: `Sent from ${shortAddress(scenario.sender)}`,
        limit: `Your agent ${shortAddress(policy.agent)}`,
        ok: scenario.sender.toLowerCase() === policy.agent.toLowerCase(),
      };
    case "per-trade": {
      const [value, limit] = usdcPair(p.amountIn, policy.maxAmountPerTrade);
      return { rule, label: RULE_LABEL[rule], value, limit, ok: p.amountIn <= policy.maxAmountPerTrade };
    }
    case "price": {
      const [value, limit] = pricePair(p.maxUsdcPerEthX6, policy.maxUsdcPerEthX6);
      return { rule, label: RULE_LABEL[rule], value, limit, ok: p.maxUsdcPerEthX6 <= policy.maxUsdcPerEthX6 };
    }
    case "slippage":
      return {
        rule,
        label: RULE_LABEL[rule],
        value: percentFromBps(p.maxSlippageBps),
        limit: percentFromBps(policy.maxSlippageBps),
        ok: p.maxSlippageBps <= policy.maxSlippageBps,
      };
    case "daily": {
      const [value, limit] = usdcPair(p.amountIn, ctx.remainingToday);
      return {
        rule,
        label: RULE_LABEL[rule],
        value,
        limit: `${limit} left today`,
        ok: p.amountIn <= ctx.remainingToday,
      };
    }
  }
}

function contractAnswer(result: ScenarioResult | undefined): string | null {
  if (!result) return null;
  if (result.status === "allowed") return "Accepted";
  return result.errorName ?? "No reason returned";
}

export function scenarioDetails(
  scenario: Scenario,
  policy: GuardrailPolicy,
  result: ScenarioResult | undefined,
  ctx: DetailsContext,
): ScenarioDetails {
  const broken = SCENARIO_RULE[scenario.id];
  const checks = CONTRACT_ORDER.map(rule => checkFor(rule, scenario, policy, ctx));
  const brokenIndex = broken ? CONTRACT_ORDER.indexOf(broken) : -1;
  const brokenLabel = broken ? RULE_LABEL[broken].toLowerCase() : "";

  const otherChecks = checks
    .filter(check => check.rule !== broken)
    .map(check =>
      // Honest about a second value over its limit: TradeVault stops at the tested rule first.
      !check.ok && brokenIndex >= 0 && CONTRACT_ORDER.indexOf(check.rule) > brokenIndex
        ? { ...check, note: `Also over, but TradeVault stops at the ${brokenLabel} first.` }
        : check,
    );

  const answer = contractAnswer(result);
  const base = { otherChecks, contractAnswer: answer, source: "TradeVault.executeBuyFor" as const };
  const p = scenario.params;

  switch (scenario.id) {
    case "stranger": {
      const agent = ctx.agentName ? `${ctx.agentName} (${shortAddress(policy.agent)})` : shortAddress(policy.agent);
      return {
        ...base,
        rule: RULE_LABEL.who,
        tried: `Sent from ${shortAddress(scenario.sender)}`,
        limit: `Your agent: ${agent}`,
      };
    }
    case "per-trade": {
      const [tried, limit] = usdcPair(p.amountIn, policy.maxAmountPerTrade);
      return { ...base, rule: RULE_LABEL["per-trade"], tried: `Tried ${tried}`, limit: `Your limit ${limit}` };
    }
    case "price": {
      const [tried, limit] = pricePair(p.maxUsdcPerEthX6, policy.maxUsdcPerEthX6);
      return { ...base, rule: RULE_LABEL.price, tried: `Tried ${tried}`, limit: `Your max ${limit}` };
    }
    case "slippage":
      return {
        ...base,
        rule: RULE_LABEL.slippage,
        tried: `Tried ${percentFromBps(p.maxSlippageBps)}`,
        limit: `Your max ${percentFromBps(policy.maxSlippageBps)}`,
      };
    case "daily": {
      const [tried, left] = usdcPair(p.amountIn, ctx.remainingToday);
      return { ...base, rule: RULE_LABEL.daily, tried: `Tried ${tried}`, limit: `Left today ${left}` };
    }
    case "allowed": {
      const [amount] = usdcPair(p.amountIn, p.amountIn);
      const quote = ctx.quoteOut ?? p.quoteOut;
      const price = quote > 0n ? ` at ${pricePair(quotedUsdcPerEthX6(p.amountIn, quote), 0n)[0]}` : "";
      return {
        ...base,
        rule: "Inside every limit",
        tried: `${amount}${price}, inside every limit`,
        limit: "Every limit of your policy",
      };
    }
  }
}

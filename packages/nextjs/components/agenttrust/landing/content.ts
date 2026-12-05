import {
  MARKET_MAX_ABS_CHANGE_24H_BPS,
  MAX_AMOUNT_IN_USDC6,
  MAX_TWAP_PREMIUM_BPS,
  RISK_RANGE_LIMIT_BPS,
  TWAP_WINDOW_S,
  USDC_DECIMALS,
} from "~~/lib/constants";
import { formatBps } from "~~/lib/format";
import type { AgentName } from "~~/lib/types";

/**
 * Copy for the landing page. Every number comes from lib/constants, so the page cannot drift
 * from the rules the agents and the decision engine really apply.
 */

export const APP_HREF = "/manual";
export const POLICY_HREF = "/autonomous";
export const LIMITATIONS_HREF = "https://github.com/emircanaydemir-commits/agenttrust#known-limitations";

export const hero = {
  eyebrow: "Ethereum Sepolia testnet",
  title: "Three agents review every trade.",
  body: "AgentTrust checks a USDC → WETH swap with three agents, each with one clear rule. A trade is proposed only when the rule passes, and TradeVault enforces your limits on-chain.",
  primaryCta: "Open app",
  secondaryCta: "Set an agent policy",
} as const;

export interface StoryStep {
  id: 1 | 2 | 3 | 4 | 5;
  title: string;
  body: string;
}

/** The scroll story. Each step drives one scene of the sticky panel. */
export const story: readonly StoryStep[] = [
  {
    id: 1,
    title: "Set your conditions",
    body: "Choose the amount, the highest price you accept, a risk profile and the slippage you allow. These are your rules, not the agents'.",
  },
  {
    id: 2,
    title: "Three agents check the trade",
    body: "Market, Risk and Cost each answer one question with yes, no or abstain, and show the numbers behind the answer.",
  },
  {
    id: 3,
    title: "A fixed rule decides",
    body: "The votes go through a fixed rule, not a majority count. The result is either a proposed trade or no trade, with the reasons listed.",
  },
  {
    id: 4,
    title: "TradeVault enforces your limits",
    body: "For an autonomous agent, the TradeVault contract checks the per-trade limit, daily limit, max price, slippage and expiry on-chain. A trade outside them reverts.",
  },
  {
    id: 5,
    title: "You stay in control",
    body: "In Manual, nothing moves until you approve and sign. In Autonomous, you can revoke the agent's policy at any time.",
  },
];

export interface AgentCopy {
  agent: AgentName;
  name: string;
  question: string;
  rule: string;
  source: string;
}

const twapMinutes = TWAP_WINDOW_S / 60;
const maxTradeUsdc = (MAX_AMOUNT_IN_USDC6 / 10n ** BigInt(USDC_DECIMALS)).toLocaleString("en-US");

export const agents: readonly AgentCopy[] = [
  {
    agent: "market",
    name: "Market agent",
    question: "Is the market calm enough?",
    rule: `Says yes when ETH moved no more than ±${formatBps(MARKET_MAX_ABS_CHANGE_24H_BPS)} in the last 24 hours.`,
    source: "CoinGecko price data, at most 10 minutes old",
  },
  {
    agent: "risk",
    name: "Risk agent",
    question: "Does the swing fit your risk profile?",
    rule: `Compares the 24-hour high–low range with your profile: ${formatBps(RISK_RANGE_LIMIT_BPS.low)} low, ${formatBps(RISK_RANGE_LIMIT_BPS.medium)} medium, ${formatBps(RISK_RANGE_LIMIT_BPS.high)} high.`,
    source: "CoinGecko 24-hour high and low",
  },
  {
    agent: "cost",
    name: "Cost agent",
    question: "Is this a fair price right now?",
    rule: `Checks the Uniswap quote against your max price and rejects it when it is more than ${formatBps(MAX_TWAP_PREMIUM_BPS)} above the pool's ${twapMinutes}-minute average.`,
    source: "Uniswap v3 quote and pool average on Sepolia",
  },
];

export const decisionRules: readonly string[] = [
  "A trade is proposed only when Risk and Cost both say yes. It is a rule, not a majority vote.",
  "Manual: a Market no becomes a warning you must acknowledge before signing.",
  "Autonomous: the Market agent must say yes too.",
  "Missing, stale or invalid data always ends in no trade.",
];

export interface GuardrailCopy {
  attempt: string;
  outcome: "blocked" | "allowed";
}

/** The same scenarios "Test my guardrails" simulates against TradeVault. */
export const guardrails: readonly GuardrailCopy[] = [
  { attempt: "A stranger tries to trade for you", outcome: "blocked" },
  { attempt: "Agent spends more than your per-trade limit", outcome: "blocked" },
  { attempt: "Agent pays above your max price", outcome: "blocked" },
  { attempt: "Agent accepts more slippage than you allow", outcome: "blocked" },
  { attempt: "Agent goes over your daily limit", outcome: "blocked" },
  { attempt: "Agent trades inside every limit", outcome: "allowed" },
];

export const modes = [
  {
    title: "Sign manually",
    body: "Run an analysis, read each agent's reasons, then approve and sign the swap yourself.",
    cta: "Open Manual",
    href: APP_HREF,
  },
  {
    title: "Set a TradeVault policy",
    body: "Give an agent a budget, a per-trade and daily limit, a max price and an expiry. Revoke it at any time.",
    cta: "Open Autonomous",
    href: POLICY_HREF,
  },
] as const;

export const facts: readonly string[] = [
  "USDC → WETH on Uniswap v3",
  "Ethereum Sepolia testnet",
  `Up to ${maxTradeUsdc} USDC per trade`,
  "Agent identity checked with ENS",
];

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
  body: "Market, Risk, and Cost review your USDC-to-WETH trade and explain their votes. Review and sign in Manual mode, or set on-chain limits for an agent in Autonomous mode.",
  primaryCta: "Open Manual",
  secondaryCta: "Explore Autonomous",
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
    body: "Enter your USDC amount, maximum price per ETH, risk profile, and slippage limit.",
  },
  {
    id: 2,
    title: "See how the agents voted",
    body: "Market, Risk, and Cost each vote yes, no, or abstain. Their reasons appear alongside their votes.",
  },
  {
    id: 3,
    title: "Review the decision",
    body: "Risk and Cost must both say yes for a proposal. A Market warning needs your acknowledgment in Manual mode, and Autonomous mode requires Market to say yes.",
  },
  {
    id: 4,
    title: "TradeVault enforces your limits",
    body: "In Autonomous mode, TradeVault checks the per-trade limit, daily limit, maximum price, slippage, and expiry on-chain. It rejects trades outside those limits.",
  },
  {
    id: 5,
    title: "Sign the trade or manage your policy",
    body: "In Manual mode, you review the minimum amount you would receive before signing. In Autonomous mode, you can revoke the agent policy at any time.",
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
    body: "Run an analysis, review the votes and minimum output, and decide whether to sign the swap.",
    cta: "Open Manual",
    href: APP_HREF,
  },
  {
    title: "Set a TradeVault policy",
    body: "Authorize an agent and set its budget, spending limits, maximum price, slippage, and expiry. You can revoke the policy at any time.",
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

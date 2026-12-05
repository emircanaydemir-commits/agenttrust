import { parseUnits } from "viem";
import { MAX_AMOUNT_IN_USDC6, MAX_SLIPPAGE_BPS, PRICE_X6_DECIMALS, USDC_DECIMALS } from "~~/lib/constants";

/**
 * Pure validation for PolicyForm (B7).
 * Returns exact offending field names so the form highlights them and shows the error right next
 * to the Approve button instead of off-screen.
 */

export type PolicyFieldName = "agent" | "validUntil" | "budget" | "maxTrade" | "daily" | "price" | "slippage";

export interface PolicyNumericInputs {
  validUntil: string;
  budget: string;
  maxTrade: string;
  daily: string;
  price: string;
  slippage: string;
}

export interface ValidatedPolicyValues {
  budget: bigint;
  validUntil: bigint;
  maxAmountPerTrade: bigint;
  dailyLimit: bigint;
  maxUsdcPerEthX6: bigint;
  maxSlippageBps: number;
}

export type AgentInputCheckResult = { ok: true; value: string } | { ok: false; message: string };

/**
 * Cleans pasted agent input (trims outer whitespace) and gives a clear error when internal spaces
 * are present instead of failing later with a generic message.
 */
export function cleanAgentInput(raw: string): AgentInputCheckResult {
  const value = raw.trim();
  if (!value) {
    return { ok: false, message: "Enter an agent wallet address or ENS name." };
  }
  if (/\s/.test(value)) {
    return { ok: false, message: "Remove spaces inside the agent address or ENS name." };
  }
  return { ok: true, value };
}

export type PolicyValidationResult =
  { ok: true; values: ValidatedPolicyValues } | { ok: false; message: string; invalidFields: PolicyFieldName[] };

function parseDecimal(value: string, precision: number): bigint | null {
  const trimmed = value.trim();
  if (!/^\d+(?:\.\d+)?$/.test(trimmed) || (trimmed.split(".")[1]?.length ?? 0) > precision) {
    return null;
  }
  return parseUnits(trimmed, precision);
}

/** Validates policy expiry and numeric limits against TradeVault's on-chain rules. */
export function validatePolicyFields(input: PolicyNumericInputs, nowUnixS: number): PolicyValidationResult {
  const expiry = Math.floor(new Date(input.validUntil.trim()).getTime() / 1000);
  if (!Number.isSafeInteger(expiry) || expiry <= nowUnixS) {
    return { ok: false, message: "Choose a future expiry.", invalidFields: ["validUntil"] };
  }

  const budget = parseDecimal(input.budget, USDC_DECIMALS);
  if (budget === null) {
    return {
      ok: false,
      message: `Total allowance must be a decimal with at most ${USDC_DECIMALS} fractional digits.`,
      invalidFields: ["budget"],
    };
  }

  const maxAmountPerTrade = parseDecimal(input.maxTrade, USDC_DECIMALS);
  if (maxAmountPerTrade === null) {
    return {
      ok: false,
      message: `Per-trade limit must be a decimal with at most ${USDC_DECIMALS} fractional digits.`,
      invalidFields: ["maxTrade"],
    };
  }

  const dailyLimit = parseDecimal(input.daily, USDC_DECIMALS);
  if (dailyLimit === null) {
    return {
      ok: false,
      message: `Daily limit must be a decimal with at most ${USDC_DECIMALS} fractional digits.`,
      invalidFields: ["daily"],
    };
  }

  const maxUsdcPerEthX6 = parseDecimal(input.price, PRICE_X6_DECIMALS);
  if (maxUsdcPerEthX6 === null) {
    return {
      ok: false,
      message: `Maximum price must be a decimal with at most ${PRICE_X6_DECIMALS} fractional digits.`,
      invalidFields: ["price"],
    };
  }

  const maxSlippageBps = parseDecimal(input.slippage, 2);
  if (maxSlippageBps === null) {
    return {
      ok: false,
      message: "Slippage must be a decimal with at most 2 fractional digits.",
      invalidFields: ["slippage"],
    };
  }

  if (maxAmountPerTrade <= 0n || maxAmountPerTrade > MAX_AMOUNT_IN_USDC6) {
    return {
      ok: false,
      message: "The per-trade limit must be above zero and at most 1,000 USDC.",
      invalidFields: ["maxTrade"],
    };
  }

  if (dailyLimit < maxAmountPerTrade) {
    return {
      ok: false,
      message: "The daily limit must be at least the per-trade limit (Allowance ≥ Daily ≥ Per-trade).",
      invalidFields: ["daily", "maxTrade"],
    };
  }

  if (budget < dailyLimit) {
    return {
      ok: false,
      message: "The total allowance must cover the daily limit (Allowance ≥ Daily ≥ Per-trade).",
      invalidFields: ["budget", "daily"],
    };
  }

  if (maxUsdcPerEthX6 === 0n) {
    return {
      ok: false,
      message: "Enter a positive maximum price.",
      invalidFields: ["price"],
    };
  }

  if (maxSlippageBps > BigInt(MAX_SLIPPAGE_BPS)) {
    return {
      ok: false,
      message: "Enter slippage between 0% and 5%.",
      invalidFields: ["slippage"],
    };
  }

  return {
    ok: true,
    values: {
      budget,
      validUntil: BigInt(expiry),
      maxAmountPerTrade,
      dailyLimit,
      maxUsdcPerEthX6,
      maxSlippageBps: Number(maxSlippageBps),
    },
  };
}

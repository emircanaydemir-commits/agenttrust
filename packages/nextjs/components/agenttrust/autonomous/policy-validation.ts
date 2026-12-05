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

export interface PolicyFormValues extends PolicyNumericInputs {
  agent: string;
}

/** Default form inputs restored by the Reset button (local UI state only; never touches onchain state). */
export const POLICY_FORM_DEFAULTS: Readonly<PolicyFormValues> = {
  agent: "",
  budget: "100",
  maxTrade: "10",
  daily: "25",
  price: "50000",
  slippage: "0.5",
  validUntil: "",
};

/** Returns a fresh mutable copy of the default PolicyForm values. */
export function defaultPolicyFormValues(): PolicyFormValues {
  return { ...POLICY_FORM_DEFAULTS };
}

/** Clear "e.g. ..." placeholders so empty inputs never look pre-filled with real values (T52 #2). */
export const POLICY_FIELD_PLACEHOLDERS: Readonly<Record<Exclude<PolicyFieldName, "validUntil">, string>> = {
  agent: "e.g. 0x… or agent.xxx.eth",
  budget: "e.g. 100",
  maxTrade: "e.g. 10",
  daily: "e.g. 25",
  price: "e.g. 50000",
  slippage: "e.g. 0.5",
};

const REQUIRED_FIELD_LABELS: readonly { key: keyof PolicyFormValues; label: string }[] = [
  { key: "agent", label: "Agent address or ENS name" },
  { key: "budget", label: "Total USDC allowance" },
  { key: "maxTrade", label: "Per-trade limit" },
  { key: "daily", label: "Daily limit" },
  { key: "price", label: "Maximum price" },
  { key: "slippage", label: "Maximum slippage" },
  { key: "validUntil", label: "Expires" },
];

/** Banner text shown when the form is locked because a policy is already active (T52 #1). */
export function policyFormLockNotice(policyActive: boolean): string | null {
  return policyActive ? "An agent policy is active. Revoke it below to set a new one." : null;
}

/** Short reason displayed below "1. Approve USDC" whenever the button cannot be submitted yet (T52 #3). */
export function approveButtonHint(input: {
  policyActive: boolean;
  canSet: boolean;
  busy: boolean;
  resolvingEns: boolean;
  ensError?: string | null;
  values: PolicyFormValues;
}): string | null {
  if (input.policyActive) {
    return "An agent policy is active. Revoke it below to set a new one.";
  }
  if (input.canSet) {
    return 'Values are locked after USDC approval. Click "2. Set agent policy" to sign them, or reload to start over.';
  }
  if (input.busy) {
    return "Waiting for your wallet transaction…";
  }
  if (input.resolvingEns) {
    return "Resolving ENS name on Sepolia…";
  }
  if (input.ensError) {
    return input.ensError;
  }
  const missing = REQUIRED_FIELD_LABELS.filter(f => !input.values[f.key].trim()).map(f => f.label);
  if (missing.length === REQUIRED_FIELD_LABELS.length) {
    return "Fill in all fields to continue.";
  }
  if (missing.length > 0) {
    return `Missing: ${missing.join(", ")}.`;
  }
  return null;
}

/** Returns true when Reset must be disabled (including after Step 1 USDC approval succeeds). */
export function isResetBlocked(input: { canSet: boolean; busy: boolean; disabled: boolean }): boolean {
  return input.canSet || input.busy || input.disabled;
}

export interface PolicyFormControlState {
  inputsLocked: boolean;
  canSubmitSetPolicy: boolean;
  resetDisabled: boolean;
  lockReason: string | null;
}

/**
 * Derives input/button lock states across the 2-step Approve -> Set flow.
 * Once Step 1 USDC approval succeeds (`canSet: true`), all policy inputs and Reset are locked
 * so visible fields can never diverge from the approved draft, while Step 2 remains enabled.
 */
export function policyFormControlState(input: {
  disabled: boolean;
  busy: boolean;
  canSet: boolean;
}): PolicyFormControlState {
  const inputsLocked = input.disabled || input.busy || input.canSet;
  return {
    inputsLocked,
    canSubmitSetPolicy: !input.disabled && !input.busy && input.canSet,
    resetDisabled: isResetBlocked(input),
    lockReason: input.canSet
      ? 'Values are locked after USDC approval. Click "2. Set agent policy" to sign them, or reload to start over.'
      : null,
  };
}

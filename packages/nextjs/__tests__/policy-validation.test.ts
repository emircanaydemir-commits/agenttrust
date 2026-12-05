import { describe, expect, it } from "vitest";
import {
  POLICY_FIELD_PLACEHOLDERS,
  POLICY_FORM_DEFAULTS,
  approveButtonHint,
  cleanAgentInput,
  defaultPolicyFormValues,
  isResetBlocked,
  policyFormControlState,
  policyFormLockNotice,
  validatePolicyFields,
} from "~~/components/agenttrust/autonomous/policy-validation";

const NOW = 1_800_000_000;
const FUTURE_ISO = new Date((NOW + 86_400) * 1000).toISOString().slice(0, 16);
const PAST_ISO = new Date((NOW - 86_400) * 1000).toISOString().slice(0, 16);

const validInput = {
  validUntil: FUTURE_ISO,
  budget: "100",
  maxTrade: "10",
  daily: "25",
  price: "50000",
  slippage: "0.5",
};

describe("validatePolicyFields (B7 inline form errors)", () => {
  it("parses valid fields into exact bigint contract values", () => {
    const res = validatePolicyFields(validInput, NOW);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.values.budget).toBe(100_000_000n);
      expect(res.values.maxAmountPerTrade).toBe(10_000_000n);
      expect(res.values.dailyLimit).toBe(25_000_000n);
      expect(res.values.maxUsdcPerEthX6).toBe(50_000_000_000n);
      expect(res.values.maxSlippageBps).toBe(50);
    }
  });

  it("flags budget and daily when daily limit exceeds total allowance", () => {
    const res = validatePolicyFields({ ...validInput, budget: "20", daily: "25" }, NOW);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.invalidFields).toEqual(["budget", "daily"]);
      expect(res.message).toMatch(/allowance/i);
    }
  });

  it("flags daily and maxTrade when daily limit is smaller than per-trade limit", () => {
    const res = validatePolicyFields({ ...validInput, maxTrade: "30", daily: "25" }, NOW);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.invalidFields).toEqual(["daily", "maxTrade"]);
      expect(res.message).toMatch(/daily limit/i);
    }
  });

  it("flags validUntil when expiry is in the past", () => {
    const res = validatePolicyFields({ ...validInput, validUntil: PAST_ISO }, NOW);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.invalidFields).toEqual(["validUntil"]);
    }
  });

  it("flags invalid price, slippage over 5%, and per-trade limit above 1,000 USDC", () => {
    expect(validatePolicyFields({ ...validInput, price: "0" }, NOW)).toMatchObject({
      ok: false,
      invalidFields: ["price"],
    });
    expect(validatePolicyFields({ ...validInput, slippage: "5.5" }, NOW)).toMatchObject({
      ok: false,
      invalidFields: ["slippage"],
    });
    expect(validatePolicyFields({ ...validInput, budget: "2000", daily: "2000", maxTrade: "1001" }, NOW)).toMatchObject(
      { ok: false, invalidFields: ["maxTrade"] },
    );
  });
});

describe("cleanAgentInput (T50 agent space trimming)", () => {
  it("trims leading and trailing spaces around ENS names and addresses", () => {
    expect(cleanAgentInput("  agent.agenttrust-demo.eth  ")).toEqual({
      ok: true,
      value: "agent.agenttrust-demo.eth",
    });
    expect(cleanAgentInput("\t 0x58aAb78686218ab0Df43DC5D9F6eF9428d2822D5 \n")).toEqual({
      ok: true,
      value: "0x58aAb78686218ab0Df43DC5D9F6eF9428d2822D5",
    });
  });

  it("returns a clear space-specific error when internal spaces are present", () => {
    expect(cleanAgentInput("agent.agenttrust-demo .eth")).toEqual({
      ok: false,
      message: "Remove spaces inside the agent address or ENS name.",
    });
    expect(cleanAgentInput("0x58aA 22D5")).toEqual({
      ok: false,
      message: "Remove spaces inside the agent address or ENS name.",
    });
  });

  it("rejects empty or whitespace-only input", () => {
    expect(cleanAgentInput("   ")).toEqual({
      ok: false,
      message: "Enter an agent wallet address or ENS name.",
    });
  });
});

describe("defaultPolicyFormValues (T52 Reset defaults)", () => {
  it("returns expected baseline defaults and leaves expiry and agent blank", () => {
    expect(defaultPolicyFormValues()).toEqual({
      agent: "",
      budget: "100",
      maxTrade: "10",
      daily: "25",
      price: "50000",
      slippage: "0.5",
      validUntil: "",
    });
  });

  it("returns a fresh copy on each reset without mutating POLICY_FORM_DEFAULTS", () => {
    const first = defaultPolicyFormValues();
    first.budget = "999";
    first.agent = "agent.agenttrust-demo.eth";
    expect(defaultPolicyFormValues()).toEqual(POLICY_FORM_DEFAULTS);
  });

  it("passes validatePolicyFields cleanly once a future expiry is provided", () => {
    const defaults = defaultPolicyFormValues();
    const res = validatePolicyFields({ ...defaults, validUntil: FUTURE_ISO }, NOW);
    expect(res.ok).toBe(true);
  });
});

describe("T52 UX findings 1–3: lock notice, example placeholders, and disabled button hint", () => {
  it("explains why the form is locked when a policy is active (finding 1)", () => {
    expect(policyFormLockNotice(false)).toBeNull();
    expect(policyFormLockNotice(true)).toBe("An agent policy is active. Revoke it below to set a new one.");
  });

  it("prefixes every placeholder with 'e.g.' so examples never look like filled values (finding 2)", () => {
    for (const placeholder of Object.values(POLICY_FIELD_PLACEHOLDERS)) {
      expect(placeholder.startsWith("e.g. ")).toBe(true);
    }
  });

  it("explains why '1. Approve USDC' is disabled or which fields are missing (finding 3)", () => {
    const empty = { agent: "", budget: "", maxTrade: "", daily: "", price: "", slippage: "", validUntil: "" };
    expect(
      approveButtonHint({ policyActive: false, canSet: false, busy: false, resolvingEns: false, values: empty }),
    ).toBe("Fill in all fields to continue.");

    const partial = { ...defaultPolicyFormValues(), agent: "", validUntil: "" };
    expect(
      approveButtonHint({ policyActive: false, canSet: false, busy: false, resolvingEns: false, values: partial }),
    ).toBe("Missing: Agent address or ENS name, Expires.");

    const complete = { ...defaultPolicyFormValues(), agent: "agent.agenttrust-demo.eth", validUntil: FUTURE_ISO };
    expect(
      approveButtonHint({ policyActive: false, canSet: false, busy: false, resolvingEns: false, values: complete }),
    ).toBeNull();
    expect(
      approveButtonHint({ policyActive: true, canSet: false, busy: false, resolvingEns: false, values: complete }),
    ).toBe("An agent policy is active. Revoke it below to set a new one.");
    expect(
      approveButtonHint({ policyActive: false, canSet: false, busy: false, resolvingEns: true, values: complete }),
    ).toBe("Resolving ENS name on Sepolia…");
    expect(
      approveButtonHint({
        policyActive: false,
        canSet: false,
        busy: false,
        resolvingEns: false,
        ensError: "This name does not point to an address on Sepolia.",
        values: complete,
      }),
    ).toBe("This name does not point to an address on Sepolia.");
  });

  it("locks all policy fields and Reset after Step 1 approval while keeping Set agent policy enabled", () => {
    const complete = { ...defaultPolicyFormValues(), agent: "agent.agenttrust-demo.eth", validUntil: FUTURE_ISO };
    expect(isResetBlocked({ canSet: false, busy: false, disabled: false })).toBe(false);
    expect(isResetBlocked({ canSet: true, busy: false, disabled: false })).toBe(true);
    expect(isResetBlocked({ canSet: false, busy: true, disabled: false })).toBe(true);
    expect(isResetBlocked({ canSet: false, busy: false, disabled: true })).toBe(true);

    expect(policyFormControlState({ disabled: false, busy: false, canSet: false })).toEqual({
      inputsLocked: false,
      canSubmitSetPolicy: false,
      resetDisabled: false,
      lockReason: null,
    });

    const approvedState = policyFormControlState({ disabled: false, busy: false, canSet: true });
    expect(approvedState.inputsLocked).toBe(true);
    expect(approvedState.canSubmitSetPolicy).toBe(true);
    expect(approvedState.resetDisabled).toBe(true);
    expect(approvedState.lockReason).toMatch(/locked after USDC approval/i);

    const busyAfterApproval = policyFormControlState({ disabled: false, busy: true, canSet: true });
    expect(busyAfterApproval.inputsLocked).toBe(true);
    expect(busyAfterApproval.canSubmitSetPolicy).toBe(false);
    expect(busyAfterApproval.resetDisabled).toBe(true);

    const hint = approveButtonHint({
      policyActive: false,
      canSet: true,
      busy: false,
      resolvingEns: false,
      values: complete,
    });
    expect(hint).toMatch(/locked after USDC approval/i);
    expect(hint).toMatch(/2\. Set agent policy/);
  });
});

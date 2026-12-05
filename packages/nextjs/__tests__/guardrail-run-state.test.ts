import { describe, expect, it } from "vitest";
import {
  type GuardrailRow,
  type GuardrailRunState,
  guardrailContextKey,
  guardrailRunReducer,
  initialRunState,
} from "~~/lib/guardrails/run-state";
import type { GuardrailPolicy } from "~~/lib/guardrails/scenarios";

const WALLET_A = "0x1CBA7da7EF26fA520D78f769241A884D9a90666a";
const WALLET_B = "0x00000000000000000000000000000000000B0B0B";
const SEPOLIA = 11155111;
const NOW = 1_800_000_000;

const policy: GuardrailPolicy = {
  agent: "0x00000000000000000000000000000000000A6E17",
  maxAmountPerTrade: 5_000_000n,
  dailyLimit: 20_000_000n,
  maxUsdcPerEthX6: 5_000_000_000n,
  maxSlippageBps: 100,
  validUntil: BigInt(NOW + 3_600),
};

const allowedRow: GuardrailRow = {
  scenario: {
    id: "allowed",
    title: "Agent makes a trade inside your limits",
    sender: policy.agent,
    params: {
      requestId: `0x${"11".repeat(32)}`,
      amountIn: 1_000_000n,
      maxUsdcPerEthX6: policy.maxUsdcPerEthX6,
      quoteOut: 1n,
      maxSlippageBps: 100,
      deadline: BigInt(NOW + 90),
    },
    expect: "allowed",
  },
  state: "done",
  result: { status: "allowed", reason: "TradeVault would allow this trade." },
};

const keyA = guardrailContextKey({ account: WALLET_A, chainId: SEPOLIA, policy, active: true });
const keyB = guardrailContextKey({ account: WALLET_B, chainId: SEPOLIA, policy, active: true });

/** Runs a full test for wallet A and returns the state with results on screen. */
function stateWithResults(): GuardrailRunState {
  let s = initialRunState(keyA);
  s = guardrailRunReducer(s, { type: "start", runId: 1, key: keyA });
  s = guardrailRunReducer(s, { type: "rows", runId: 1, key: keyA, rows: [allowedRow] });
  return guardrailRunReducer(s, { type: "finish", runId: 1, key: keyA });
}

describe("guardrailContextKey", () => {
  it("is null without a connected wallet or chain", () => {
    expect(guardrailContextKey({ chainId: SEPOLIA, policy, active: true })).toBeNull();
    expect(guardrailContextKey({ account: WALLET_A, policy, active: true })).toBeNull();
  });

  it("ignores address case", () => {
    expect(guardrailContextKey({ account: WALLET_A.toLowerCase(), chainId: SEPOLIA, policy, active: true })).toBe(keyA);
  });

  it("changes with the wallet, the chain, any policy field and the policy becoming inactive", () => {
    const keys = [
      keyA,
      keyB,
      guardrailContextKey({ account: WALLET_A, chainId: 31337, policy, active: true }),
      guardrailContextKey({ account: WALLET_A, chainId: SEPOLIA, policy: { ...policy, dailyLimit: 1n }, active: true }),
      guardrailContextKey({
        account: WALLET_A,
        chainId: SEPOLIA,
        policy: { ...policy, agent: "0x00000000000000000000000000000000000A6E18" },
        active: true,
      }),
      guardrailContextKey({ account: WALLET_A, chainId: SEPOLIA, policy, active: false }),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("guardrailRunReducer", () => {
  it("shows the results of the current run", () => {
    const s = stateWithResults();
    expect(s.rows).toEqual([allowedRow]);
    expect(s.running).toBe(false);
  });

  it("clears the results when the wallet changes after they appear", () => {
    const s = guardrailRunReducer(stateWithResults(), { type: "context", key: keyB });
    expect(s).toEqual(initialRunState(keyB));
  });

  it("does not write a result that returns after the wallet changed during a run", () => {
    let s = guardrailRunReducer(initialRunState(keyA), { type: "start", runId: 1, key: keyA });
    s = guardrailRunReducer(s, { type: "context", key: keyB });
    s = guardrailRunReducer(s, { type: "rows", runId: 1, key: keyA, rows: [allowedRow] });
    s = guardrailRunReducer(s, { type: "fail", runId: 1, key: keyA });
    s = guardrailRunReducer(s, { type: "finish", runId: 1, key: keyA });
    expect(s).toEqual(initialRunState(keyB));
  });

  it("does not write a result after switching to wallet B and back to wallet A", () => {
    let s = guardrailRunReducer(initialRunState(keyA), { type: "start", runId: 1, key: keyA });
    s = guardrailRunReducer(s, { type: "context", key: keyB });
    s = guardrailRunReducer(s, { type: "context", key: keyA });
    s = guardrailRunReducer(s, { type: "rows", runId: 1, key: keyA, rows: [allowedRow] });
    expect(s.rows).toBeNull();
  });

  it("clears results and drops a running test when the chain changes", () => {
    const keyOtherChain = guardrailContextKey({ account: WALLET_A, chainId: 31337, policy, active: true });
    expect(guardrailRunReducer(stateWithResults(), { type: "context", key: keyOtherChain }).rows).toBeNull();

    let s = guardrailRunReducer(initialRunState(keyA), { type: "start", runId: 1, key: keyA });
    s = guardrailRunReducer(s, { type: "context", key: keyOtherChain });
    s = guardrailRunReducer(s, { type: "rows", runId: 1, key: keyA, rows: [allowedRow] });
    expect(s).toEqual(initialRunState(keyOtherChain));
  });

  it("clears results and drops a running test when the policy changes or expires", () => {
    const keyNewPolicy = guardrailContextKey({
      account: WALLET_A,
      chainId: SEPOLIA,
      policy: { ...policy, maxAmountPerTrade: 1n },
      active: true,
    });
    const keyExpired = guardrailContextKey({ account: WALLET_A, chainId: SEPOLIA, policy, active: false });
    for (const key of [keyNewPolicy, keyExpired]) {
      expect(guardrailRunReducer(stateWithResults(), { type: "context", key }).rows).toBeNull();

      let s = guardrailRunReducer(initialRunState(keyA), { type: "start", runId: 1, key: keyA });
      s = guardrailRunReducer(s, { type: "context", key });
      s = guardrailRunReducer(s, { type: "rows", runId: 1, key: keyA, rows: [allowedRow] });
      expect(s).toEqual(initialRunState(key));
    }
  });

  it("ignores an older run once a newer one has started", () => {
    let s = guardrailRunReducer(initialRunState(keyA), { type: "start", runId: 1, key: keyA });
    s = guardrailRunReducer(s, { type: "start", runId: 2, key: keyA });
    s = guardrailRunReducer(s, { type: "rows", runId: 1, key: keyA, rows: [allowedRow] });
    s = guardrailRunReducer(s, { type: "finish", runId: 1, key: keyA });
    expect(s.rows).toBeNull();
    expect(s.running).toBe(true);
  });

  it("keeps the same state when the context does not change", () => {
    const s = stateWithResults();
    expect(guardrailRunReducer(s, { type: "context", key: keyA })).toBe(s);
  });

  it("does not start a run for a context that is no longer current", () => {
    const s = initialRunState(keyB);
    expect(guardrailRunReducer(s, { type: "start", runId: 1, key: keyA })).toBe(s);
  });
});

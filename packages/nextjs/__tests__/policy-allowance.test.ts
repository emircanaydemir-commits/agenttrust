import { afterEach, describe, expect, it, vi } from "vitest";
import { readPolicyAllowanceAtBlock } from "~~/lib/policy-allowance";

afterEach(() => vi.useRealTimers());

describe("readPolicyAllowanceAtBlock", () => {
  it("reads the receipt block even when the RPC's latest state is behind", async () => {
    const budget = 100_000_000n;
    const read = vi.fn(async (block?: bigint) => (block === 420n ? budget : 0n));
    expect(await read()).toBe(0n);
    expect(await readPolicyAllowanceAtBlock(read, 420n)).toBe(budget);
    expect(read).toHaveBeenLastCalledWith(420n);
  });

  it("reports a bounded timeout if the RPC never returns the block state", async () => {
    vi.useFakeTimers();
    const pending = readPolicyAllowanceAtBlock(() => new Promise<bigint>(() => undefined), 420n);
    const check = expect(pending).rejects.toThrow("USDC allowance verification timed out");
    await vi.advanceTimersByTimeAsync(5_000);
    await check;
    expect(vi.getTimerCount()).toBe(0);
  });
});

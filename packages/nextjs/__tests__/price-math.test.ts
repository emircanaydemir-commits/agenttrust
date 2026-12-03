import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  PriceMathError,
  ceilDiv,
  computeMinOuts,
  effectiveMinOut,
  priceFloorMinOut,
  quotedUsdcPerEthX6,
  userApprovedMinOut,
} from "~~/lib/pricing/math";

type CeilDivCase = { name: string; a: string; b: string; expected: string };
type Case = {
  name: string;
  amountIn: string;
  maxUsdcPerEthX6: string;
  quoteOut: string;
  maxSlippageBps: string;
  priceFloorMinOut: string;
  userApprovedMinOut: string;
  effectiveMinOut: string;
  quotedUsdcPerEthX6: string;
};

// Same file the Solidity test (PriceMath.t.sol) reads.
const vectors = JSON.parse(readFileSync(path.resolve(__dirname, "../../shared/vectors/price-math.json"), "utf8")) as {
  ceilDivCases: CeilDivCase[];
  cases: Case[];
};

const expectCode = (fn: () => unknown, code: string) => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(PriceMathError);
    expect((e as PriceMathError).code).toBe(code);
    return;
  }
  throw new Error(`expected PriceMathError ${code}`);
};

describe("shared vectors (identical to PriceMath.sol)", () => {
  it("has the expected number of vectors", () => {
    expect(vectors.ceilDivCases.length).toBeGreaterThanOrEqual(6);
    expect(vectors.cases.length).toBeGreaterThanOrEqual(10);
  });

  it.each(vectors.ceilDivCases)("ceilDiv: $name", c => {
    expect(ceilDiv(BigInt(c.a), BigInt(c.b))).toBe(BigInt(c.expected));
  });

  it.each(vectors.cases)("price math: $name", c => {
    const amountIn = BigInt(c.amountIn);
    const maxPrice = BigInt(c.maxUsdcPerEthX6);
    const quoteOut = BigInt(c.quoteOut);
    const bps = Number(c.maxSlippageBps);

    const floor = priceFloorMinOut(amountIn, maxPrice);
    const approved = userApprovedMinOut(quoteOut, bps);

    expect(floor).toBe(BigInt(c.priceFloorMinOut));
    expect(approved).toBe(BigInt(c.userApprovedMinOut));
    expect(effectiveMinOut(floor, approved)).toBe(BigInt(c.effectiveMinOut));
    expect(quotedUsdcPerEthX6(amountIn, quoteOut)).toBe(BigInt(c.quotedUsdcPerEthX6));

    expect(computeMinOuts(amountIn, maxPrice, quoteOut, bps)).toEqual({
      priceFloorMinOutWethWei: c.priceFloorMinOut,
      userApprovedMinOutWethWei: c.userApprovedMinOut,
      effectiveMinOutWethWei: c.effectiveMinOut,
    });
  });
});

describe("errors mirror Solidity", () => {
  it("DivisionByZero", () => {
    expectCode(() => ceilDiv(100n, 0n), "DivisionByZero");
    expectCode(() => ceilDiv(0n, 0n), "DivisionByZero");
    expectCode(() => priceFloorMinOut(100n, 0n), "DivisionByZero");
    expectCode(() => quotedUsdcPerEthX6(100n, 0n), "DivisionByZero");
  });

  it("InvalidSlippageBps for > 500, negative or non-integer", () => {
    expect(userApprovedMinOut(10_000n, 500)).toBe(9_500n);
    expectCode(() => userApprovedMinOut(10_000n, 501), "InvalidSlippageBps");
    expectCode(() => userApprovedMinOut(10_000n, -1), "InvalidSlippageBps");
    expectCode(() => userApprovedMinOut(10_000n, 1.5), "InvalidSlippageBps");
  });

  it("rejects negative and overflowing uint256 inputs", () => {
    expectCode(() => ceilDiv(-1n, 3n), "InvalidUint");
    expectCode(() => priceFloorMinOut(1n << 250n, 3n), "InvalidUint"); // amountIn * 1e18 overflows
  });
});

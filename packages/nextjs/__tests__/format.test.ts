import { describe, expect, it } from "vitest";
import { formatBps, formatDecimal, formatUsdc, formatUsdcPerEth, formatWeth } from "~~/lib/format";

describe("display formatting", () => {
  it("formats USDC/ETH prices with thousands separators and 2 decimals (cut, not rounded)", () => {
    expect(formatUsdcPerEth("47102497418")).toBe("47,102.49 USDC/ETH");
    expect(formatUsdcPerEth(50_000_000_000n)).toBe("50,000 USDC/ETH");
    expect(formatUsdcPerEth("3200000000")).toBe("3,200 USDC/ETH");
  });

  it("formats WETH amounts with up to 8 decimals", () => {
    expect(formatWeth("106151483979414")).toBe("0.00010615 WETH");
    expect(formatWeth("100000000000000")).toBe("0.0001 WETH");
    expect(formatWeth("31680000000000000")).toBe("0.03168 WETH");
  });

  it("never shows a tiny positive amount as zero", () => {
    expect(formatWeth("1")).toBe("<0.00000001 WETH");
    expect(formatWeth("0")).toBe("0 WETH");
    expect(formatDecimal(-1n, 18, 2)).toBe(">-0.01");
  });

  it("formats USDC amounts", () => {
    expect(formatUsdc("5000000")).toBe("5 USDC");
    expect(formatUsdc("1000000000")).toBe("1,000 USDC");
    expect(formatUsdc("1500001")).toBe("1.5 USDC");
  });

  it("formats basis points as percentages", () => {
    expect(formatBps(1136)).toBe("11.36%");
    expect(formatBps(1000)).toBe("10%");
    expect(formatBps(-900)).toBe("-9%");
    expect(formatBps(270)).toBe("2.7%");
    expect(formatBps(10_000)).toBe("100%");
    expect(formatBps("500")).toBe("5%");
  });
});

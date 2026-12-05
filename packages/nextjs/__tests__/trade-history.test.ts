import { describe, expect, it } from "vitest";
import { TRADE_VAULT_DEPLOY_BLOCK } from "~~/lib/constants";
import { explorerTxUrl } from "~~/lib/explorer";
import { type SwapExecutedLog, sortNewestFirst, toHistoryRow } from "~~/lib/history/trade-history";

// Real autonomous trade on Sepolia (TradeVault 0x2EC3…Ec97).
const REAL_TX = "0xd8a7dfa541943db0c64eaf1a933d1eb0a71c928c8cf8f3a97e43916a49b84e9e" as const;
const REAL: SwapExecutedLog = {
  transactionHash: REAL_TX,
  blockNumber: 12271002n,
  args: {
    user: "0x1CBA7da7EF26fA520D78f769241A884D9a90666a",
    amountIn: 5_000_000n,
    amountOut: 106_246_254_168_039n,
    autonomous: true,
  },
};

// Manual example (fixture: test only).
const MANUAL: SwapExecutedLog = {
  transactionHash: `0x${"ab".repeat(32)}`,
  blockNumber: 12_270_500n,
  args: { amountIn: 10_000_000n, amountOut: 211_000_000_000_000n, autonomous: false },
};

describe("toHistoryRow", () => {
  it("formats the real autonomous Sepolia trade exactly", () => {
    const row = toHistoryRow(REAL, 1_796_400_000n)!;
    expect(row).toMatchObject({
      txHash: REAL_TX,
      blockNumber: 12271002n,
      at: 1_796_400_000,
      mode: "Autonomous",
      usdcIn: "5",
      wethOut: "0.000106246254168039",
    });
    // 5e6 * 1e18 / 106246254168039 = 47,060.482641… USDC/ETH (bc), cut to 2 decimals
    expect(row.priceUsdcPerEth).toBe("47,060.48");
  });

  it("labels manual trades and computes their price", () => {
    const row = toHistoryRow(MANUAL, 1_796_300_000)!;
    expect(row.mode).toBe("Manual");
    expect(row.usdcIn).toBe("10");
    expect(row.wethOut).toBe("0.000211");
    expect(row.priceUsdcPerEth).toBe("47,393.36");
  });

  it("returns a null price instead of dividing by zero", () => {
    const row = toHistoryRow({ ...MANUAL, args: { ...MANUAL.args, amountOut: 0n } }, 0)!;
    expect(row.wethOut).toBe("0");
    expect(row.priceUsdcPerEth).toBeNull();
  });

  it("skips logs with missing fields instead of guessing", () => {
    expect(toHistoryRow({ ...REAL, transactionHash: null }, 0)).toBeNull();
    expect(toHistoryRow({ ...REAL, blockNumber: null }, 0)).toBeNull();
    expect(toHistoryRow({ ...REAL, args: { amountIn: 1n } }, 0)).toBeNull();
  });
});

describe("sortNewestFirst", () => {
  it("orders by block, newest first, without mutating the input", () => {
    const rows = [toHistoryRow(MANUAL, 1)!, toHistoryRow(REAL, 2)!];
    const sorted = sortNewestFirst(rows);
    expect(sorted.map(r => r.blockNumber)).toEqual([12271002n, 12_270_500n]);
    expect(rows[0].blockNumber).toBe(12_270_500n);
  });
});

describe("explorer link and deploy block", () => {
  it("links Sepolia txs to Etherscan and returns null elsewhere", () => {
    expect(explorerTxUrl(11155111, REAL_TX)).toBe(`https://sepolia.etherscan.io/tx/${REAL_TX}`);
    expect(explorerTxUrl(31337, REAL_TX)).toBeNull();
    expect(explorerTxUrl(1, REAL_TX)).toBeNull();
  });

  it("starts event scans at the TradeVault deploy block", () => {
    expect(TRADE_VAULT_DEPLOY_BLOCK).toBe(12269649n);
  });
});

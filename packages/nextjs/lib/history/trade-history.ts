import { ONE_ETHER_WEI, PRICE_X6_DECIMALS, USDC_DECIMALS, WETH_DECIMALS } from "~~/lib/constants";
import { formatDecimal } from "~~/lib/format";

/**
 * T40: turn TradeVault SwapExecuted events into history rows.
 * event SwapExecuted(address indexed user, bytes32 indexed requestId, uint256 amountIn,
 *                    uint256 amountOut, uint256 effectiveMinOut, bool autonomous);
 * Display only: amounts stay bigint until they are formatted; no float math.
 */
export interface SwapExecutedLog {
  transactionHash: `0x${string}` | null;
  blockNumber: bigint | null;
  args: {
    user?: `0x${string}`;
    requestId?: `0x${string}`;
    amountIn?: bigint;
    amountOut?: bigint;
    effectiveMinOut?: bigint;
    autonomous?: boolean;
  };
}

export interface HistoryRow {
  txHash: `0x${string}`;
  blockNumber: bigint;
  at: number; // unix seconds (block timestamp)
  mode: "Manual" | "Autonomous";
  usdcIn: string; // USDC, 6 decimals, exact
  wethOut: string; // WETH, 18 decimals, exact
  priceUsdcPerEth: string | null; // USDC per 1 ETH, 2 decimals (cut); null when amountOut is 0
}

/** Returns null when the log is missing a field we need (it is then skipped, never guessed). */
export function toHistoryRow(log: SwapExecutedLog, blockTimestamp: bigint | number): HistoryRow | null {
  const { amountIn, amountOut, autonomous } = log.args ?? {};
  if (!log.transactionHash || log.blockNumber === null || log.blockNumber === undefined) return null;
  if (typeof amountIn !== "bigint" || typeof amountOut !== "bigint" || typeof autonomous !== "boolean") return null;

  // USDC (6) per 1 ETH (18) in X6: amountIn * 1e18 / amountOut. Integer division, display only.
  const priceX6 = amountOut === 0n ? null : (amountIn * ONE_ETHER_WEI) / amountOut;

  return {
    txHash: log.transactionHash,
    blockNumber: log.blockNumber,
    at: Number(blockTimestamp),
    mode: autonomous ? "Autonomous" : "Manual",
    usdcIn: formatDecimal(amountIn, USDC_DECIMALS, USDC_DECIMALS),
    wethOut: formatDecimal(amountOut, WETH_DECIMALS, WETH_DECIMALS),
    priceUsdcPerEth: priceX6 === null ? null : formatDecimal(priceX6, PRICE_X6_DECIMALS, 2),
  };
}

/** Newest first: by block, then by tx hash for a stable order inside one block. */
export function sortNewestFirst(rows: readonly HistoryRow[]): HistoryRow[] {
  return [...rows].sort((a, b) =>
    a.blockNumber === b.blockNumber ? b.txHash.localeCompare(a.txHash) : a.blockNumber < b.blockNumber ? 1 : -1,
  );
}

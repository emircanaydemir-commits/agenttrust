/**
 * AgentTrust constants (docs/ARCHITECTURE.md sections 5 and 7.4).
 * Demo thresholds only — not calibrated for real investing.
 * Amounts are bigint; BPS and seconds are number.
 */
import type { RiskProfile } from "./types";

// ── Units ─────────────────────────────────────────────
export const USDC_DECIMALS = 6;
export const WETH_DECIMALS = 18;
export const PRICE_X6_DECIMALS = 6; // contract USDC/ETH price
export const PRICE_X8_DECIMALS = 8; // backend market price
export const BPS_DENOMINATOR = 10_000;
export const ONE_ETHER_WEI = 10n ** 18n;

// ── Durations (seconds) ───────────────────────────────
export const MAX_MARKET_DATA_AGE_S = 600; // market data at most 10 min old
export const QUOTE_TTL_S = 90; // quote valid for 90 s
export const TX_DEADLINE_S = 90; // tx deadline, always <= quoteExpiresAt
export const TWAP_WINDOW_S = 1800; // Uniswap pool average price window: 30 min

// ── Limits ────────────────────────────────────────────
export const MAX_SLIPPAGE_BPS = 500;
export const MAX_AMOUNT_IN_USDC6 = 1_000n * 10n ** 6n; // 1,000 USDC per trade (demo)

// ── Agent thresholds (BPS) ────────────────────────────
/** Market: YES if -500 <= change24hBps <= 500 (inclusive). */
export const MARKET_MAX_ABS_CHANGE_24H_BPS = 500;

/** Risk: YES if range24hBps <= limit for the profile. */
export const RISK_RANGE_LIMIT_BPS: Readonly<Record<RiskProfile, number>> = {
  low: 500,
  medium: 1000,
  high: 2000,
};

/** Cost: NO if the quote is more than this far above the pool's 30-minute average price (TWAP). */
export const MAX_TWAP_PREMIUM_BPS = 200;

// ── TradeVault (Sepolia) ──────────────────────────────
/**
 * Block in which the autonomous-mode TradeVault (0x2EC3…Ec97) was deployed on Sepolia.
 * Source: packages/foundry/broadcast (run-latest.json) of the deploy tx; deployedContracts.ts has no
 * deployedOnBlock, so event scans must start here instead of block 0.
 */
export const TRADE_VAULT_DEPLOY_BLOCK = 12269649n;

// ── Market data ───────────────────────────────────────
export const MARKET_ASSET_ID = "ethereum";
export const MARKET_VS_CURRENCY = "usd";

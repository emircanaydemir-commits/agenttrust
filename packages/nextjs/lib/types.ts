/**
 * AgentTrust shared types — LOCKED (docs/ARCHITECTURE.md section 4).
 * Change only with team approval.
 * Token amounts: string (raw units) in JSON, bigint in code. Times: Unix seconds.
 */

// ── Temel ─────────────────────────────────────────────
export type RiskProfile = "low" | "medium" | "high";
export type Vote = "YES" | "NO" | "ABSTAIN";
export type AgentName = "market" | "risk" | "cost";
export type Mode = "manual" | "autonomous";

export type ReasonCode =
  | "RISK_VETO"
  | "COST_VETO"
  | "MARKET_REQUIRED" // MARKET_REQUIRED: sadece otonom modda
  | "STALE_MARKET_DATA"
  | "STALE_QUOTE"
  | "INVALID_DATA"
  | "MISSING_AGENT"
  | "DUPLICATE_AGENT"
  | "QUOTE_UNAVAILABLE"
  | "MARKET_DATA_UNAVAILABLE"
  | "OK";

// ── Kullanıcı girdisi ─────────────────────────────────
export interface UserConditions {
  amountInUsdc6: string; // ör. "100000000" = 100 USDC
  maxUsdcPerEthX6: string; // ör. "3200000000" = 3.200 USDC / ETH
  riskProfile: RiskProfile;
  maxSlippageBps: number; // 0..500
}

export interface AnalyzeRequest {
  conditions: UserConditions;
  userAddress: `0x${string}`;
  chainId: number;
  requestId?: `0x${string}`; // Yeniden analizde aynı niyet için gönderilir
  mode?: Mode; // Varsayılan "manual"
}

// ── Veri kaynakları ───────────────────────────────────
export interface MarketSnapshot {
  source: string; // ör. "coingecko"
  priceUsdX8: string; // Gerçek piyasa fiyatı, 8 ondalık
  change24hBps: number; // 24 saatlik değişim (BPS, işaretli)
  high24hUsdX8: string;
  low24hUsdX8: string;
  observedAtUnixSeconds: number; // Sağlayıcının verdiği güncellenme zamanı
  receivedAtUnixSeconds: number; // Bizim aldığımız zaman
}

export interface Quote {
  quoteId: string;
  chainId: number;
  tokenIn: `0x${string}`; // USDC
  tokenOut: `0x${string}`; // WETH
  poolFee: number; // ör. 500 / 3000
  amountInUsdc6: string;
  quoteOutWethWei: string;
  quotedUsdcPerEthX6: string; // "Teklif edilen alış fiyatı"
  quotedAtUnixSeconds: number;
  quoteExpiresAtUnixSeconds: number;
}

// ── Ajan çıktısı ──────────────────────────────────────
export interface AgentResult {
  agent: AgentName;
  vote: Vote;
  metrics: Record<string, string | number>; // Ajana özgü ölçümler ve eşikler
  reasonCode: ReasonCode;
  reasonFacts: string[]; // Şablon/LLM metninin dayandığı kısa gerçekler
  observedAtUnixSeconds: number;
}

// ── Karar ─────────────────────────────────────────────
export type Decision = "PROPOSED" | "NO_TRADE";

export interface DecisionResult {
  decision: Decision;
  reasonCodes: ReasonCode[]; // Çift veto: ["RISK_VETO", "COST_VETO"]
  marketWarning: boolean; // Market NO/ABSTAIN ve manuel mod
  yesCount: number;
  noCount: number;
  abstainCount: number;
}

// ── İmzalanacak parametreler (ITradeVault.BuyParams ile birebir) ──
export interface BuyParams {
  requestId: `0x${string}`; // bytes32
  amountIn: string; // USDC 6
  maxUsdcPerEthX6: string;
  quoteOut: string; // WETH wei
  maxSlippageBps: number;
  deadline: number; // Unix saniye
}

export interface MinOuts {
  priceFloorMinOutWethWei: string;
  userApprovedMinOutWethWei: string;
  effectiveMinOutWethWei: string;
}

// ── /api/analyze cevabı ───────────────────────────────
export interface AnalysisResult {
  requestId: `0x${string}`;
  analysisId: string;
  mode: Mode;
  conditions: UserConditions;
  market: MarketSnapshot | null;
  quote: Quote | null;
  agents: AgentResult[]; // Her zaman 3 eleman, sırası: market, risk, cost
  decision: DecisionResult;
  explanation: { text: string; source: "template" | "llm" };
  buyParams: BuyParams | null; // Sadece PROPOSED ise dolu
  minOuts: MinOuts | null;
  validUntilUnixSeconds: number; // min(veri tazeliği sınırı, quote süresi)
  createdAtUnixSeconds: number;
}

// ── İşlem sonucu ──────────────────────────────────────
export interface TradeResult {
  status: "CONFIRMED" | "CONTRACT_REVERTED" | "USER_REJECTED";
  txHash?: `0x${string}`;
  blockNumber?: string;
  amountOutWethWei?: string;
  revertReason?: string;
}

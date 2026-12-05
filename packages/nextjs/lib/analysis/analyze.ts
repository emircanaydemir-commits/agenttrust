import { z } from "zod";
import { cost } from "~~/lib/agents/cost";
import { market } from "~~/lib/agents/market";
import { risk } from "~~/lib/agents/risk";
import { MAX_AMOUNT_IN_USDC6, MAX_MARKET_DATA_AGE_S, MAX_SLIPPAGE_BPS, TX_DEADLINE_S } from "~~/lib/constants";
import { decide } from "~~/lib/decision/engine";
import { buildTemplateExplanation } from "~~/lib/explain/templates";
import { type Bytes32, isBytes32, newAnalysisId, newRequestId } from "~~/lib/ids";
import { type MarketDataProvider, marketSnapshotIssue } from "~~/lib/market-data/provider";
import { computeMinOuts } from "~~/lib/pricing/math";
import { nowUnixSeconds } from "~~/lib/time";
import type {
  AgentResult,
  AnalysisResult,
  AnalyzeRequest,
  BuyParams,
  MarketSnapshot,
  MinOuts,
  Quote,
  ReasonCode,
} from "~~/lib/types";
import type { QuoteProvider } from "~~/lib/uniswap/quote";
import type { PoolTwap, TwapProvider } from "~~/lib/uniswap/twap";

/**
 * POST /api/analyze flow (ARCHITECTURE.md 7.1).
 *
 * 1. Validate input (400 only for invalid input).
 * 2. requestId is kept on re-analysis, otherwise generated; analysisId is new every call.
 * 3. Market data, the quote and (when configured) the pool's average price are fetched in parallel.
 *    Failures become data issues, never errors. A failed average price makes the Cost agent vote NO.
 * 4. The three agents run (pure functions).
 * 5. engine.decide is the ONLY place the decision is made; any data issue -> NO_TRADE.
 * 6. buyParams + minOuts only when PROPOSED.
 * 7. Template explanation (the LLM layer, when added, may only rephrase it).
 */

// ── Input validation ────────────────────────────────────

const UINT_RE = /^\d+$/;
const uintString = z.string().regex(UINT_RE, "must be a non-negative integer string");
// zod still runs refinements after a failed regex, so never call BigInt on an unchecked string.
const asUint = (v: string): bigint | null => (UINT_RE.test(v) ? BigInt(v) : null);

const conditionsSchema = z.object({
  amountInUsdc6: uintString
    .refine(v => (asUint(v) ?? 1n) > 0n, "must be greater than 0")
    .refine(v => (asUint(v) ?? 0n) <= MAX_AMOUNT_IN_USDC6, `must be at most ${MAX_AMOUNT_IN_USDC6} (1,000 USDC)`),
  maxUsdcPerEthX6: uintString.refine(v => (asUint(v) ?? 1n) > 0n, "must be greater than 0"),
  riskProfile: z.enum(["low", "medium", "high"]),
  maxSlippageBps: z.number().int().min(0).max(MAX_SLIPPAGE_BPS),
});

const requestSchema = z.object({
  conditions: conditionsSchema,
  userAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/, "must be a 0x-prefixed 20-byte address"),
  chainId: z.number().int().positive(),
  requestId: z
    .string()
    .refine(v => isBytes32(v), "must be a 0x-prefixed 32-byte hex string")
    .optional(),
  mode: z.enum(["manual", "autonomous"]).optional(),
});

export class AnalyzeInputError extends Error {
  constructor(readonly issues: string[]) {
    super(`Invalid analyze request: ${issues.join("; ")}`);
    this.name = "AnalyzeInputError";
  }
}

/** Validates an untrusted body. Throws AnalyzeInputError listing every problem. */
export function parseAnalyzeRequest(body: unknown, expectedChainId: number): AnalyzeRequest {
  const result = requestSchema.safeParse(body);
  if (!result.success) {
    throw new AnalyzeInputError(result.error.issues.map(i => `${i.path.join(".") || "(body)"}: ${i.message}`));
  }
  const data = result.data;
  if (data.chainId !== expectedChainId) {
    throw new AnalyzeInputError([`chainId: must be ${expectedChainId}`]);
  }
  return {
    conditions: data.conditions,
    userAddress: data.userAddress as `0x${string}`,
    chainId: data.chainId,
    requestId: data.requestId as Bytes32 | undefined,
    mode: data.mode,
  };
}

// ── Quote checks ────────────────────────────────────────

/** Checks a quote the way analyze must before trusting it. Returns the data issue code, or null. */
export function quoteIssue(
  quote: Quote | null,
  now: number,
  expected: { chainId: number; amountInUsdc6: string },
): ReasonCode | null {
  if (!quote) return "QUOTE_UNAVAILABLE";
  if (
    !Number.isSafeInteger(quote.quotedAtUnixSeconds) ||
    !Number.isSafeInteger(quote.quoteExpiresAtUnixSeconds) ||
    quote.quotedAtUnixSeconds > now ||
    quote.chainId !== expected.chainId ||
    quote.amountInUsdc6 !== expected.amountInUsdc6 ||
    !/^\d+$/.test(quote.quoteOutWethWei) ||
    BigInt(quote.quoteOutWethWei) === 0n
  ) {
    return "INVALID_DATA";
  }
  if (now >= quote.quoteExpiresAtUnixSeconds) return "STALE_QUOTE";
  return null;
}

// ── Analyze ─────────────────────────────────────────────

export interface AnalyzeDeps {
  marketData: MarketDataProvider;
  quotes: QuoteProvider;
  /** Uniswap pool average price for the Cost agent. Omitted on the local mock chain (no pool there). */
  twap?: TwapProvider;
  /** Chain the quotes and TradeVault live on (31337 with USE_MOCKS). */
  chainId: number;
  now?: () => number;
  newAnalysisId?: () => string;
  newRequestId?: () => Bytes32;
}

type Settled<T> = { value: T; issue: null } | { value: null; issue: ReasonCode };

async function settle<T>(promise: Promise<T>, fallback: ReasonCode): Promise<Settled<T>> {
  try {
    return { value: await promise, issue: null };
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    // Only the adapters' own codes are passed through; anything else is "unavailable".
    return { value: null, issue: code === "INVALID_DATA" ? "INVALID_DATA" : fallback };
  }
}

export async function analyze(request: AnalyzeRequest, deps: AnalyzeDeps): Promise<AnalysisResult> {
  const clock = deps.now ?? nowUnixSeconds;
  const mode = request.mode ?? "manual";
  const { conditions } = request;
  const requestId = request.requestId ?? (deps.newRequestId ?? newRequestId)();
  const analysisId = (deps.newAnalysisId ?? newAnalysisId)();

  // 3. Parallel fetch; errors become data issues.
  const [marketRes, quoteRes, twapRes] = await Promise.all([
    settle<MarketSnapshot>(deps.marketData.getSnapshot(), "MARKET_DATA_UNAVAILABLE"),
    settle<Quote>(deps.quotes.getQuote(BigInt(conditions.amountInUsdc6)), "QUOTE_UNAVAILABLE"),
    deps.twap ? settle<PoolTwap>(deps.twap.getTwap(), "QUOTE_UNAVAILABLE") : undefined,
  ]);
  // Read the clock AFTER fetching: the quote is stamped when it arrives, and a decision time
  // earlier than the quote's own timestamp would wrongly flag it as INVALID_DATA.
  const now = clock();
  const snapshot = marketRes.value;
  const quote = quoteRes.value;

  // 4. Agents (pure).
  const agents: AgentResult[] = [
    market(snapshot, now),
    risk(snapshot, conditions.riskProfile, now),
    // undefined = check not configured; null = requested but unreadable (Cost votes NO).
    cost(quote, conditions, now, twapRes ? twapRes.value : undefined),
  ];

  // 5. Data issues are collected here; only the engine decides.
  const dataIssues: ReasonCode[] = [];
  const addIssue = (code: ReasonCode | null) => {
    if (code && !dataIssues.includes(code)) dataIssues.push(code);
  };
  addIssue(marketRes.issue ?? marketSnapshotIssue(snapshot, now));
  addIssue(
    quoteRes.issue ?? quoteIssue(quote, now, { chainId: deps.chainId, amountInUsdc6: conditions.amountInUsdc6 }),
  );

  const decision = decide(agents, { mode, dataIssues });

  // Valid until the older of: market data freshness limit, quote expiry.
  const limits = [
    snapshot ? snapshot.observedAtUnixSeconds + MAX_MARKET_DATA_AGE_S : now,
    quote ? quote.quoteExpiresAtUnixSeconds : now,
  ];
  const validUntilUnixSeconds = Math.max(now, Math.min(...limits));

  // 6. Signing params only for PROPOSED.
  let buyParams: BuyParams | null = null;
  let minOuts: MinOuts | null = null;
  if (decision.decision === "PROPOSED" && quote) {
    buyParams = {
      requestId,
      amountIn: conditions.amountInUsdc6,
      maxUsdcPerEthX6: conditions.maxUsdcPerEthX6,
      quoteOut: quote.quoteOutWethWei,
      maxSlippageBps: conditions.maxSlippageBps,
      // Always <= quote expiry (ARCHITECTURE.md 5.4).
      deadline: Math.min(now + TX_DEADLINE_S, quote.quoteExpiresAtUnixSeconds),
    };
    minOuts = computeMinOuts(
      BigInt(conditions.amountInUsdc6),
      BigInt(conditions.maxUsdcPerEthX6),
      BigInt(quote.quoteOutWethWei),
      conditions.maxSlippageBps,
    );
  }

  return {
    requestId,
    analysisId,
    mode,
    conditions,
    market: snapshot,
    quote,
    agents,
    decision,
    explanation: {
      text: buildTemplateExplanation({ decision, agents, mode, quote, market: snapshot }),
      source: "template",
    },
    buyParams,
    minOuts,
    validUntilUnixSeconds,
    createdAtUnixSeconds: now,
  };
}

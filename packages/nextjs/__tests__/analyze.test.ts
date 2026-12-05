import { describe, expect, it } from "vitest";
import { AnalyzeInputError, analyze, parseAnalyzeRequest, quoteIssue } from "~~/lib/analysis/analyze";
import { QUOTE_TTL_S, TX_DEADLINE_S } from "~~/lib/constants";
import { createMockMarketDataProvider } from "~~/lib/market-data/mock";
import { MarketDataError, type MarketDataProvider } from "~~/lib/market-data/provider";
import { computeMinOuts } from "~~/lib/pricing/math";
import type { AnalyzeRequest, MarketSnapshot, Quote } from "~~/lib/types";
import { createMockQuoteProvider } from "~~/lib/uniswap/mock";
import { QuoteError, type QuoteProvider } from "~~/lib/uniswap/quote";
import type { TwapProvider } from "~~/lib/uniswap/twap";

const NOW = 1_796_330_000;
const LOCAL = 31337;
const REQ_ID = `0x${"ab".repeat(32)}` as const;

const request = (overrides: Partial<AnalyzeRequest["conditions"]> = {}, extra: Partial<AnalyzeRequest> = {}) =>
  ({
    conditions: {
      amountInUsdc6: "100000000", // 100 USDC
      maxUsdcPerEthX6: "2000000000", // 2,000 USDC/ETH (mock quote is 1,600)
      riskProfile: "medium", // mock range ≈ 513 BPS <= 1,000
      maxSlippageBps: 100,
      ...overrides,
    },
    userAddress: "0x1CBA7da7EF26fA520D78f769241A884D9a90666a",
    chainId: LOCAL,
    ...extra,
  }) satisfies AnalyzeRequest;

const marketData = (overrides: Partial<MarketSnapshot> = {}) => createMockMarketDataProvider(overrides, () => NOW);
const quotes = () => createMockQuoteProvider(undefined, () => NOW);
const failingMarket: MarketDataProvider = {
  getSnapshot: () => Promise.reject(new MarketDataError("MARKET_DATA_UNAVAILABLE", "down")),
};
const quoteFrom = (fn: () => Promise<Quote>): QuoteProvider => ({ getQuote: fn });

const deps = (over: Partial<Parameters<typeof analyze>[1]> = {}) => ({
  marketData: marketData(),
  quotes: quotes(),
  chainId: LOCAL,
  now: () => NOW,
  newAnalysisId: () => "analysis-1",
  newRequestId: () => REQ_ID,
  ...over,
});

describe("analyze: normal case", () => {
  it("PROPOSED with buyParams and minOuts that match the price math", async () => {
    const result = await analyze(request(), deps());

    expect(result.decision).toMatchObject({ decision: "PROPOSED", reasonCodes: [], marketWarning: false });
    expect(result.agents.map(a => a.agent)).toEqual(["market", "risk", "cost"]);
    expect(result.agents.map(a => a.vote)).toEqual(["YES", "YES", "YES"]);
    expect(result.requestId).toBe(REQ_ID);
    expect(result.analysisId).toBe("analysis-1");
    expect(result.createdAtUnixSeconds).toBe(NOW);

    const quote = result.quote!;
    expect(result.buyParams).toEqual({
      requestId: REQ_ID,
      amountIn: "100000000",
      maxUsdcPerEthX6: "2000000000",
      quoteOut: quote.quoteOutWethWei,
      maxSlippageBps: 100,
      deadline: NOW + TX_DEADLINE_S,
    });
    expect(result.buyParams!.deadline).toBeLessThanOrEqual(quote.quoteExpiresAtUnixSeconds);
    expect(result.minOuts).toEqual(computeMinOuts(100_000_000n, 2_000_000_000n, BigInt(quote.quoteOutWethWei), 100));
    expect(result.validUntilUnixSeconds).toBe(NOW + QUOTE_TTL_S);
  });

  it("labels mock data as simulated in the template explanation", async () => {
    const result = await analyze(request(), deps());
    expect(result.explanation.source).toBe("template");
    expect(result.explanation.text).toContain("Trade proposed");
    expect(result.explanation.text).toContain("Simulated data");
    expect(result.explanation.text).toContain("not investment advice");
  });

  it("keeps the requestId on re-analysis and issues a new analysisId", async () => {
    const given = `0x${"cd".repeat(32)}` as const;
    let n = 0;
    const d = deps({ newAnalysisId: () => `a-${++n}` });
    const first = await analyze(request({}, { requestId: given }), d);
    const second = await analyze(request({}, { requestId: given }), d);
    expect([first.requestId, second.requestId]).toEqual([given, given]);
    expect(first.analysisId).not.toBe(second.analysisId);
  });

  it("a quote that arrives a few seconds into the analysis is still valid (clock read after fetching)", async () => {
    let t = NOW;
    const slowQuotes: QuoteProvider = {
      getQuote: async amountIn => {
        t += 2; // the RPC call takes 2 s; the quote is stamped on arrival
        return createMockQuoteProvider(undefined, () => t).getQuote(amountIn);
      },
    };
    const result = await analyze(request(), deps({ quotes: slowQuotes, now: () => t }));
    expect(result.decision.decision).toBe("PROPOSED");
    expect(result.createdAtUnixSeconds).toBe(NOW + 2);
  });

  it("market NO in manual mode -> PROPOSED with marketWarning", async () => {
    const result = await analyze(request(), deps({ marketData: marketData({ change24hBps: -900 }) }));
    expect(result.decision).toMatchObject({ decision: "PROPOSED", marketWarning: true });
    expect(result.explanation.text).toContain("Warning");
  });

  it("market NO in autonomous mode -> NO_TRADE (MARKET_REQUIRED)", async () => {
    const result = await analyze(
      request({}, { mode: "autonomous" }),
      deps({ marketData: marketData({ change24hBps: -900 }) }),
    );
    expect(result.decision).toMatchObject({ decision: "NO_TRADE", reasonCodes: ["MARKET_REQUIRED"] });
    expect(result.buyParams).toBeNull();
  });
});

describe("analyze: vetoes and data issues -> NO_TRADE", () => {
  it("no market data -> NO_TRADE with MARKET_DATA_UNAVAILABLE", async () => {
    const result = await analyze(request(), deps({ marketData: failingMarket }));
    expect(result.decision.decision).toBe("NO_TRADE");
    expect(result.decision.reasonCodes).toContain("MARKET_DATA_UNAVAILABLE");
    expect(result.market).toBeNull();
    expect(result.buyParams).toBeNull();
    expect(result.minOuts).toBeNull();
    expect(result.validUntilUnixSeconds).toBe(NOW);
  });

  it("no quote -> NO_TRADE with QUOTE_UNAVAILABLE", async () => {
    const result = await analyze(
      request(),
      deps({ quotes: quoteFrom(() => Promise.reject(new QuoteError("QUOTE_UNAVAILABLE", "rpc down"))) }),
    );
    expect(result.decision.decision).toBe("NO_TRADE");
    expect(result.decision.reasonCodes).toContain("QUOTE_UNAVAILABLE");
    expect(result.quote).toBeNull();
    expect(result.buyParams).toBeNull();
  });

  it("an unexpected adapter error is still a data issue, never a crash", async () => {
    const result = await analyze(request(), deps({ quotes: quoteFrom(() => Promise.reject(new TypeError("boom"))) }));
    expect(result.decision.reasonCodes).toContain("QUOTE_UNAVAILABLE");
  });

  it("adapter INVALID_DATA is passed through", async () => {
    const result = await analyze(
      request(),
      deps({ quotes: quoteFrom(() => Promise.reject(new QuoteError("INVALID_DATA", "zero out"))) }),
    );
    expect(result.decision.reasonCodes).toContain("INVALID_DATA");
  });

  it("stale market data -> NO_TRADE with STALE_MARKET_DATA", async () => {
    const result = await analyze(request(), deps({ marketData: marketData({ observedAtUnixSeconds: NOW - 601 }) }));
    expect(result.decision.decision).toBe("NO_TRADE");
    expect(result.decision.reasonCodes).toContain("STALE_MARKET_DATA");
  });

  it("expired quote -> NO_TRADE with STALE_QUOTE", async () => {
    const old = createMockQuoteProvider(undefined, () => NOW - QUOTE_TTL_S);
    const result = await analyze(request(), deps({ quotes: old }));
    expect(result.decision.decision).toBe("NO_TRADE");
    expect(result.decision.reasonCodes).toContain("STALE_QUOTE");
  });

  it("quote from another chain -> NO_TRADE with INVALID_DATA", async () => {
    const result = await analyze(request(), deps({ chainId: 11155111 }));
    expect(result.decision.decision).toBe("NO_TRADE");
    expect(result.decision.reasonCodes).toContain("INVALID_DATA");
  });

  it("max price below the quoted price -> COST_VETO", async () => {
    const result = await analyze(request({ maxUsdcPerEthX6: "1500000000" }), deps());
    expect(result.decision).toMatchObject({ decision: "NO_TRADE", reasonCodes: ["COST_VETO"] });
    expect(result.explanation.text).toContain("No trade");
  });

  it("low risk profile with a 513 BPS range -> RISK_VETO", async () => {
    const result = await analyze(request({ riskProfile: "low" }), deps());
    expect(result.decision).toMatchObject({ decision: "NO_TRADE", reasonCodes: ["RISK_VETO"] });
  });
});

describe("parseAnalyzeRequest", () => {
  it("accepts a valid request", () => {
    expect(parseAnalyzeRequest(request(), LOCAL).conditions.amountInUsdc6).toBe("100000000");
  });

  it.each([
    ["zero amount", request({ amountInUsdc6: "0" })],
    ["amount above 1,000 USDC", request({ amountInUsdc6: "1000000001" })],
    ["decimal amount", request({ amountInUsdc6: "1.5" })],
    ["zero max price", request({ maxUsdcPerEthX6: "0" })],
    ["slippage above 500", request({ maxSlippageBps: 501 })],
    ["negative slippage", request({ maxSlippageBps: -1 })],
    ["unknown risk profile", request({ riskProfile: "yolo" as never })],
    ["bad address", request({}, { userAddress: "0x123" as never })],
    ["bad requestId", request({}, { requestId: "0x1234" as never })],
    ["unknown mode", request({}, { mode: "turbo" as never })],
    ["not an object", "hello"],
  ])("rejects %s", (_, body) => {
    expect(() => parseAnalyzeRequest(body, LOCAL)).toThrow(AnalyzeInputError);
  });

  it("rejects the wrong chain", () => {
    expect(() => parseAnalyzeRequest(request(), 11155111)).toThrow("chainId: must be 11155111");
  });
});

describe("quoteIssue", () => {
  const expected = { chainId: LOCAL, amountInUsdc6: "100000000" };
  const base = async () => createMockQuoteProvider(undefined, () => NOW).getQuote(100_000_000n);

  it("null -> QUOTE_UNAVAILABLE, fresh -> null", async () => {
    expect(quoteIssue(null, NOW, expected)).toBe("QUOTE_UNAVAILABLE");
    expect(quoteIssue(await base(), NOW, expected)).toBeNull();
  });

  it("expires exactly at quoteExpiresAt", async () => {
    const q = await base();
    expect(quoteIssue(q, q.quoteExpiresAtUnixSeconds - 1, expected)).toBeNull();
    expect(quoteIssue(q, q.quoteExpiresAtUnixSeconds, expected)).toBe("STALE_QUOTE");
  });

  it("amount mismatch or a quote from the future -> INVALID_DATA", async () => {
    const q = await base();
    expect(quoteIssue(q, NOW, { ...expected, amountInUsdc6: "5000000" })).toBe("INVALID_DATA");
    expect(quoteIssue({ ...q, quotedAtUnixSeconds: NOW + 10 }, NOW, expected)).toBe("INVALID_DATA");
  });
});

describe("analyze: Uniswap pool average price (TWAP)", () => {
  // The mock quote is 1,600 USDC/ETH.
  const twapAt = (twapUsdcPerEthX6: string): TwapProvider => ({
    getTwap: async () => ({
      pool: "0x3289680dD4d6C10bb19b899729cda5eEF58AEfF1",
      windowSeconds: 1800,
      averageTick: 0,
      twapUsdcPerEthX6,
      observedAtUnixSeconds: NOW,
    }),
  });
  const costOf = (result: Awaited<ReturnType<typeof analyze>>) => result.agents[2];

  it("skips the check when no TWAP provider is configured", async () => {
    const result = await analyze(request(), deps());
    expect(costOf(result).metrics).not.toHaveProperty("twapUsdcPerEthX6");
    expect(result.decision.decision).toBe("PROPOSED");
  });

  it("PROPOSED when the quote is close to the average, with the average in the explanation", async () => {
    const result = await analyze(request(), deps({ twap: twapAt("1590000000") }));
    expect(result.decision.decision).toBe("PROPOSED");
    expect(costOf(result).metrics).toMatchObject({ twapUsdcPerEthX6: "1590000000", twapPremiumBps: 62 });
    expect(result.explanation.text).toContain("Uniswap 30-minute average: 1,590 USDC/ETH");
  });

  it("NO_TRADE with COST_VETO when the quote is far above the average", async () => {
    const result = await analyze(request(), deps({ twap: twapAt("1500000000") }));
    expect(result.decision).toMatchObject({ decision: "NO_TRADE", reasonCodes: ["COST_VETO"] });
    expect(costOf(result)).toMatchObject({ vote: "NO", reasonCode: "COST_VETO" });
    expect(result.buyParams).toBeNull();
  });

  it("NO_TRADE when the average cannot be read: an unchecked quote is never proposed", async () => {
    const failing: TwapProvider = { getTwap: () => Promise.reject(new QuoteError("QUOTE_UNAVAILABLE", "rpc down")) };
    const result = await analyze(request(), deps({ twap: failing }));
    expect(result.decision).toMatchObject({ decision: "NO_TRADE", reasonCodes: ["COST_VETO"] });
    expect(costOf(result)).toMatchObject({ vote: "NO", reasonCode: "QUOTE_UNAVAILABLE" });
    expect(result.explanation.text).not.toContain("rpc down");
  });
});

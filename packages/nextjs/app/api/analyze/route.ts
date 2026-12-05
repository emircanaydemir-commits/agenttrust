import { NextResponse } from "next/server";
import { AnalyzeInputError, analyze, parseAnalyzeRequest } from "~~/lib/analysis/analyze";
import { getServerEnv } from "~~/lib/env";
import { getMarketDataProvider } from "~~/lib/market-data";
import { getQuoteProvider, getTwapProvider } from "~~/lib/uniswap";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LOCAL_CHAIN_ID = 31337;

/**
 * POST /api/analyze (ARCHITECTURE.md 7.1).
 * 200 with NO_TRADE when data or the quote is missing; 400 only for invalid input.
 * Error bodies never include env values, RPC URLs or stack traces.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "INVALID_INPUT", issues: ["body: must be valid JSON"] }, { status: 400 });
  }

  try {
    const env = getServerEnv();
    const chainId = env.USE_MOCKS ? LOCAL_CHAIN_ID : env.NEXT_PUBLIC_CHAIN_ID!;
    const input = parseAnalyzeRequest(body, chainId);
    const result = await analyze(input, {
      marketData: getMarketDataProvider(),
      quotes: getQuoteProvider(),
      twap: getTwapProvider() ?? undefined,
      chainId,
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AnalyzeInputError) {
      return NextResponse.json({ error: "INVALID_INPUT", issues: error.issues }, { status: 400 });
    }
    console.error("[api/analyze] unexpected error:", error instanceof Error ? error.name : typeof error);
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500 });
  }
}

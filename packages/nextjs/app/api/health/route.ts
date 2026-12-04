import { NextResponse } from "next/server";
import { getServerEnv } from "~~/lib/env";
import { nowUnixSeconds } from "~~/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/health: configuration summary only. Never returns keys, RPC URLs or other secrets. */
export async function GET() {
  try {
    const env = getServerEnv();
    return NextResponse.json(
      {
        ok: true,
        useMocks: env.USE_MOCKS,
        chainId: env.USE_MOCKS ? 31337 : env.NEXT_PUBLIC_CHAIN_ID,
        marketDataProvider: env.USE_MOCKS ? "mock" : env.MARKET_DATA_PROVIDER,
        quoteSource: env.USE_MOCKS ? "mock" : "uniswap-v3-quoterv2",
        poolFee: env.USE_MOCKS ? null : env.POOL_FEE,
        llmEnabled: env.LLM_ENABLED,
        time: nowUnixSeconds(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ ok: false, error: "INVALID_CONFIG" }, { status: 500 });
  }
}

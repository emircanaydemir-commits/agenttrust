import { NextResponse } from "next/server";
import { readLogEntries } from "~~/lib/autonomous/log-store";
import type { AutonomousLogResponse } from "~~/lib/autonomous/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;
const POSITIVE_INT_RE = /^\d+$/;

function parseLimitParam(raw: string | null): number {
  if (!raw || !POSITIVE_INT_RE.test(raw)) return DEFAULT_LIMIT;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > MAX_LIMIT) {
    return DEFAULT_LIMIT;
  }
  return parsed;
}

export async function GET(request: Request): Promise<NextResponse<AutonomousLogResponse | { error: string }>> {
  const { searchParams } = new URL(request.url);
  const limit = parseLimitParam(searchParams.get("limit"));

  try {
    const entries = await readLogEntries({ limit });
    return NextResponse.json<AutonomousLogResponse>(
      { entries },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json({ error: "INTERNAL_ERROR" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}

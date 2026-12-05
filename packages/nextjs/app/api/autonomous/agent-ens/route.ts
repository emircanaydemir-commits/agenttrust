import { NextResponse } from "next/server";
import { normalizeEnsName } from "~~/lib/ens/agent-identity";

export const dynamic = "force-dynamic";

/**
 * Returns the normalized `RUNNER_AGENT_ENS` configured on the server, or `null` when unset.
 * Never hardcodes a name and never exposes secrets or RPC URLs.
 */
export function GET() {
  const raw = process.env.RUNNER_AGENT_ENS;
  const ensName = raw ? normalizeEnsName(raw) : null;
  return NextResponse.json({ ensName }, { headers: { "Cache-Control": "no-store" } });
}

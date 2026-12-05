"use client";

import { useEffect, useRef, useState } from "react";
import { formatUnits } from "viem";
import { sepolia } from "viem/chains";
import { z } from "zod";
import {
  ArrowPathIcon,
  CheckCircleIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  MinusCircleIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import {
  type ActivityStatusBadge,
  activityStatusBadges,
  formatActivityMessage,
  resolveActivityAgentRows,
} from "~~/components/agenttrust/autonomous/activity-presentation";
import type { AutonomousLogEntry, AutonomousLogStatus } from "~~/lib/autonomous/types";
import { USDC_DECIMALS } from "~~/lib/constants";
import { readableReasons } from "~~/lib/explain/reason-label";
import { explorerTxUrl } from "~~/lib/explorer";
import { autonomousLogFixture } from "~~/lib/mock/autonomous-log-fixtures";
import { nowUnixSeconds } from "~~/lib/time";

/**
 * T28 / B5 / T52: autonomous activity log (ARCHITECTURE.md 10.3–10.4).
 * Polls GET /api/autonomous/log every 5 s. Until the T26 endpoint exists (404 or unreachable),
 * it shows the simulated fixture, clearly labelled, and never links simulated hashes to an explorer.
 */
export const AUTONOMOUS_LOG_URL = "/api/autonomous/log";
export const AUTONOMOUS_LOG_POLL_MS = 5_000;

const vote = z.enum(["YES", "NO", "ABSTAIN"]);
const hex = z.string().regex(/^0x[0-9a-fA-F]*$/) as unknown as z.ZodType<`0x${string}`>;
const entrySchema = z.object({
  at: z.number().int().nonnegative(),
  user: hex,
  requestId: hex.nullable(),
  analysisId: z.string().nullable(),
  decision: z.enum(["PROPOSED", "NO_TRADE"]).nullable(),
  reasonCodes: z.array(z.string()),
  votes: z.object({ market: vote, risk: vote, cost: vote }).nullable(),
  amountInUsdc6: z.string().regex(/^\d+$/).nullable(),
  status: z.enum(["NO_TRADE", "SIMULATION_FAILED", "SUBMITTED", "CONFIRMED", "REVERTED", "ERROR"]),
  txHash: hex.nullable(),
  message: z.string(),
});
const responseSchema = z.object({ entries: z.array(entrySchema) });

/** Validates an /api/autonomous/log body. Returns entries newest first, or null when the shape is wrong. */
export function parseAutonomousLog(body: unknown): AutonomousLogEntry[] | null {
  const parsed = responseSchema.safeParse(body);
  if (!parsed.success) return null;
  return [...(parsed.data.entries as AutonomousLogEntry[])].sort((a, b) => b.at - a.at);
}

/** Re-exported from lib/explorer so ActivityLog and the History page share one link rule. */
export { explorerTxUrl };

export type LogSource = "api" | "simulated";

/** 404 (endpoint not built yet) or a network failure falls back to the simulated log; other errors are shown. */
export function shouldUseFixture(status: number | "network-error"): boolean {
  return status === 404 || status === "network-error";
}

/** Unique React key per log row; includes status so same-second SUBMITTED/CONFIRMED pairs never collide. */
export function activityLogEntryKey(
  entry: Pick<AutonomousLogEntry, "at" | "status" | "analysisId" | "requestId">,
  index: number,
): string {
  return `${entry.at}-${entry.status}-${entry.analysisId ?? entry.requestId ?? index}`;
}

const voteClasses = { YES: "badge-success", NO: "badge-error", ABSTAIN: "badge-warning" } as const;
const statusClasses: Record<AutonomousLogStatus, string> = {
  CONFIRMED: "badge-success",
  SUBMITTED: "badge-secondary",
  NO_TRADE: "badge-ghost",
  SIMULATION_FAILED: "badge-warning",
  REVERTED: "badge-error",
  ERROR: "badge-error",
};

const statusIconStyles: Record<AutonomousLogStatus, string> = {
  CONFIRMED: "bg-success/15 text-success",
  SUBMITTED: "bg-primary/10 text-primary",
  NO_TRADE: "bg-base-200 text-base-content/70",
  SIMULATION_FAILED: "bg-warning/15 text-warning",
  REVERTED: "bg-error/15 text-error",
  ERROR: "bg-error/15 text-error",
};

function StatusRowIcon({ status }: { status: AutonomousLogStatus }) {
  const cls = "h-4 w-4";
  switch (status) {
    case "CONFIRMED":
      return <CheckCircleIcon className={cls} aria-hidden="true" />;
    case "SUBMITTED":
      return <ArrowPathIcon className={cls} aria-hidden="true" />;
    case "SIMULATION_FAILED":
      return <ExclamationTriangleIcon className={cls} aria-hidden="true" />;
    case "REVERTED":
    case "ERROR":
      return <XCircleIcon className={cls} aria-hidden="true" />;
    case "NO_TRADE":
    default:
      return <MinusCircleIcon className={cls} aria-hidden="true" />;
  }
}

function badgeClass(tone: ActivityStatusBadge["tone"]): string {
  return tone === "outline" ? "badge-outline" : statusClasses[tone];
}

function formatTime(at: number, now: number): string {
  const ago = Math.max(0, now - at);
  const rel = ago < 60 ? `${ago}s ago` : ago < 3600 ? `${Math.floor(ago / 60)}m ago` : `${Math.floor(ago / 3600)}h ago`;
  return `${new Date(at * 1000).toLocaleTimeString()} · ${rel}`;
}

export function ActivityLog({ chainId = sepolia.id }: { chainId?: number }) {
  const [entries, setEntries] = useState<AutonomousLogEntry[]>([]);
  const [source, setSource] = useState<LogSource | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(nowUnixSeconds());
  const inFlight = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    const showFixture = () => {
      if (cancelled) return;
      setEntries(autonomousLogFixture(nowUnixSeconds()).entries);
      setSource("simulated");
      setError(null);
    };

    async function load() {
      if (inFlight.current) return;
      inFlight.current = true;
      try {
        const res = await fetch(AUTONOMOUS_LOG_URL, { cache: "no-store", signal: controller.signal });
        if (cancelled) return;
        if (shouldUseFixture(res.status)) return showFixture();
        if (!res.ok) {
          setError(`Activity log request failed (HTTP ${res.status}).`);
          return;
        }
        const parsed = parseAutonomousLog(await res.json());
        if (cancelled) return;
        if (!parsed) {
          setError("Activity log response has an unexpected format.");
          return;
        }
        setEntries(parsed);
        setSource("api");
        setError(null);
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        if (shouldUseFixture("network-error")) showFixture();
      } finally {
        inFlight.current = false;
        if (!cancelled) setNow(nowUnixSeconds());
      }
    }

    void load();
    const timer = setInterval(() => void load(), AUTONOMOUS_LOG_POLL_MS);
    return () => {
      cancelled = true;
      controller.abort();
      clearInterval(timer);
    };
  }, []);

  const simulated = source === "simulated";

  return (
    <section aria-label="Autonomous activity log" className="card border border-base-300 bg-base-100 shadow-sm">
      <div className="card-body gap-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <ClockIcon className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="m-0 text-base font-semibold">Activity log</h2>
              <p className="m-0 text-xs text-base-content/60">Recent autonomous evaluation rounds and swaps.</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-base-content/60">
            {simulated && <span className="badge badge-sm badge-warning rounded-full">Simulated log</span>}
            <span className="badge badge-sm badge-ghost rounded-full">Refreshes every 5 s</span>
          </div>
        </div>

        {simulated && (
          <p className="m-0 text-xs text-base-content/70">
            The runner endpoint is not available yet, so this is sample data. These are not real transactions.
          </p>
        )}
        {error && (
          <p role="alert" className="alert alert-error m-0 py-2 text-sm">
            {error}
          </p>
        )}
        {source === null && !error && <p className="m-0 text-sm text-base-content/70">Loading activity…</p>}
        {source !== null && entries.length === 0 && (
          <p className="m-0 rounded-lg border border-base-300 bg-base-200/30 p-4 text-sm text-base-content/70">
            No autonomous rounds yet.
          </p>
        )}

        {entries.length > 0 && (
          <ol className="m-0 flex list-none flex-col gap-3 p-0" aria-live="polite">
            {entries.map((e, i) => {
              const link = simulated ? null : explorerTxUrl(chainId, e.txHash);
              const formatted = formatActivityMessage(e.message);
              const agentRows = resolveActivityAgentRows(e.votes, formatted.agentLines);
              const hasAgentReasons = agentRows.some(row => row.reason.length > 0);
              const badges = activityStatusBadges(e);
              return (
                <li
                  key={activityLogEntryKey(e, i)}
                  className="flex items-start gap-3 rounded-xl border border-base-300 bg-base-100 p-4 text-sm"
                >
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${statusIconStyles[e.status]}`}
                  >
                    <StatusRowIcon status={e.status} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="m-0 font-medium text-base-content">{formatted.summary}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-base-content/60 tabular-nums">
                          <span>{formatTime(e.at, now)}</span>
                          {e.amountInUsdc6 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-base-content/80">
                                {formatUnits(BigInt(e.amountInUsdc6), USDC_DECIMALS)} USDC
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {badges.map(b => (
                          <span key={b.label} className={`badge badge-sm rounded-full ${badgeClass(b.tone)}`}>
                            {b.label}
                          </span>
                        ))}
                      </div>
                    </div>

                    {agentRows.length > 0 ? (
                      hasAgentReasons ? (
                        <ul
                          className="m-0 mt-2.5 flex list-none flex-col gap-1.5 rounded-lg border border-base-300 bg-base-200/30 p-2.5 text-xs"
                          aria-label="Agent votes"
                        >
                          {agentRows.map(row => (
                            <li key={row.agent} className="flex flex-wrap items-baseline gap-2">
                              <span className={`badge badge-xs shrink-0 rounded-full ${voteClasses[row.vote]}`}>
                                {row.agent} {row.vote}
                              </span>
                              {row.reason && <span className="text-base-content/80">{row.reason}</span>}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <div className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Agent votes">
                          {agentRows.map(row => (
                            <span key={row.agent} className={`badge badge-sm rounded-full ${voteClasses[row.vote]}`}>
                              {row.agent} {row.vote}
                            </span>
                          ))}
                        </div>
                      )
                    ) : (
                      <div className="mt-2.5">
                        <span className="badge badge-sm badge-ghost rounded-full">No votes</span>
                      </div>
                    )}

                    {formatted.notes.map(note => (
                      <p key={note} className="m-0 mt-1.5 text-xs text-base-content/70">
                        {note}
                      </p>
                    ))}

                    {readableReasons(e.reasonCodes).length > 0 && (
                      <p className="m-0 mt-2 break-words text-xs text-base-content/70">
                        Reason: {readableReasons(e.reasonCodes).join(" ")}
                      </p>
                    )}

                    {e.txHash &&
                      (link ? (
                        <a className="link mt-2 inline-block text-xs" href={link} target="_blank" rel="noreferrer">
                          View transaction on Sepolia Etherscan
                        </a>
                      ) : (
                        <p className="m-0 mt-2 break-all text-xs text-base-content/60">
                          Tx {simulated ? "(simulated)" : ""}: <code>{e.txHash}</code>
                        </p>
                      ))}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}

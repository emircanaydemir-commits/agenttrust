"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AnalysisResult, Mode, UserConditions } from "~~/lib/types";

/** What GET /api/health tells the UI about the server's data sources. Never contains secrets. */
export interface AnalysisServerInfo {
  chainId: number;
  useMocks: boolean;
  marketDataProvider: string;
  quoteSource: string;
}

export type AnalysisState =
  | { status: "idle"; result: null }
  | { status: "loading"; result: AnalysisResult | null }
  | { status: "success"; result: AnalysisResult }
  | { status: "error"; result: AnalysisResult | null; message: string; issues: string[] };

export interface AnalyzeOptions {
  userAddress: `0x${string}`;
  /** Pass the previous requestId only when re-analysing the same intent (T20 revalidation). */
  requestId?: `0x${string}`;
  mode?: Mode;
}

const isAnalysisResult = (value: unknown): value is AnalysisResult =>
  typeof value === "object" &&
  value !== null &&
  "decision" in value &&
  "agents" in value &&
  Array.isArray((value as { agents: unknown }).agents);

/**
 * Calls POST /api/analyze (T18). The server makes every decision; this hook only transports it.
 * - The chainId sent is the one the server reports in /api/health, so mock and live modes both match.
 * - A new call aborts the previous one, and late responses from older calls are ignored.
 */
export function useAnalysis() {
  const [server, setServer] = useState<AnalysisServerInfo | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [state, setState] = useState<AnalysisState>({ status: "idle", result: null });
  const controllerRef = useRef<AbortController | null>(null);
  const sequenceRef = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/health", { cache: "no-store", signal: controller.signal })
      .then(async response => {
        const body = (await response.json()) as Partial<AnalysisServerInfo> & { ok?: boolean };
        if (!response.ok || !body.ok || typeof body.chainId !== "number") throw new Error("health");
        setServer({
          chainId: body.chainId,
          useMocks: Boolean(body.useMocks),
          marketDataProvider: String(body.marketDataProvider ?? "unknown"),
          quoteSource: String(body.quoteSource ?? "unknown"),
        });
      })
      .catch(error => {
        if (controller.signal.aborted) return;
        setServerError(error instanceof Error && error.message === "health" ? "SERVER_CONFIG" : "UNREACHABLE");
      });
    return () => controller.abort();
  }, []);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const analyze = useCallback(
    async (conditions: UserConditions, options: AnalyzeOptions): Promise<AnalysisResult | null> => {
      if (!server) {
        setState(previous => ({
          status: "error",
          result: previous.result,
          message: "The analysis server is not ready yet. Try again in a moment.",
          issues: [],
        }));
        return null;
      }

      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      const sequence = ++sequenceRef.current;
      const isCurrent = () => sequence === sequenceRef.current;

      setState(previous => ({ status: "loading", result: previous.result }));

      try {
        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "content-type": "application/json" },
          cache: "no-store",
          signal: controller.signal,
          body: JSON.stringify({
            conditions,
            userAddress: options.userAddress,
            chainId: server.chainId,
            ...(options.requestId ? { requestId: options.requestId } : {}),
            ...(options.mode ? { mode: options.mode } : {}),
          }),
        });
        const body: unknown = await response.json().catch(() => null);
        if (!isCurrent()) return null;

        if (response.ok && isAnalysisResult(body)) {
          setState({ status: "success", result: body });
          return body;
        }

        const rawIssues = body && typeof body === "object" ? (body as { issues?: unknown }).issues : undefined;
        const issues = response.status === 400 && Array.isArray(rawIssues) ? rawIssues.map(String) : [];
        setState(previous => ({
          status: "error",
          result: previous.result,
          message:
            response.status === 400
              ? "The server rejected these conditions."
              : "The analysis failed on the server. Try again.",
          issues,
        }));
        return null;
      } catch {
        if (!isCurrent() || controller.signal.aborted) return null;
        setState(previous => ({
          status: "error",
          result: previous.result,
          message: "Could not reach the analysis server. Check your connection and try again.",
          issues: [],
        }));
        return null;
      }
    },
    [server],
  );

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    sequenceRef.current++;
    setState({ status: "idle", result: null });
  }, []);

  return { server, serverError, state, analyze, reset };
}

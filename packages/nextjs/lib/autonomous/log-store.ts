import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { AutonomousLogEntry } from "~~/lib/autonomous/types";

const DEFAULT_LOG_LIMIT = 50;
const MAX_LOG_LIMIT = 200;

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const BYTES32_RE = /^0x[0-9a-fA-F]{64}$/;
const DIGITS_RE = /^\d+$/;

const voteSchema = z.enum(["YES", "NO", "ABSTAIN"]);
const statusSchema = z.enum(["NO_TRADE", "SIMULATION_FAILED", "SUBMITTED", "CONFIRMED", "REVERTED", "ERROR"]);

const hexAddressSchema = z
  .string()
  .regex(ADDRESS_RE, "Expected a 0x-prefixed 20-byte hex address")
  .transform(v => v as `0x${string}`);

const hexBytes32Schema = z
  .string()
  .regex(BYTES32_RE, "Expected a 0x-prefixed 32-byte hex string")
  .transform(v => v as `0x${string}`);

export const autonomousLogEntrySchema = z.object({
  at: z.number().int().nonnegative(),
  user: hexAddressSchema,
  requestId: hexBytes32Schema.nullable(),
  analysisId: z.string().min(1).nullable(),
  decision: z.enum(["PROPOSED", "NO_TRADE"]).nullable(),
  reasonCodes: z.array(z.string()),
  votes: z
    .object({
      market: voteSchema,
      risk: voteSchema,
      cost: voteSchema,
    })
    .nullable(),
  amountInUsdc6: z.string().regex(DIGITS_RE, "Expected an unsigned integer string").nullable(),
  status: statusSchema,
  txHash: hexBytes32Schema.nullable(),
  message: z.string(),
});

function resolveEnvLogPath(): string | undefined {
  const configured = process.env.AUTONOMOUS_LOG_PATH?.trim();
  return configured ? configured : undefined;
}

export const DEFAULT_LOG_PATH: string =
  resolveEnvLogPath() ?? path.join(process.cwd(), ".data", "autonomous-log.jsonl");

function resolveTargetPath(filePath?: string): string {
  if (filePath && filePath.trim() !== "") return filePath;
  return resolveEnvLogPath() ?? DEFAULT_LOG_PATH;
}

function resolveLimit(limit?: number): number {
  if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1) {
    return DEFAULT_LOG_LIMIT;
  }
  return Math.min(limit, MAX_LOG_LIMIT);
}

/** Validates and appends one JSONL entry, creating parent directories if needed. */
export async function appendLogEntry(entry: AutonomousLogEntry, filePath?: string): Promise<void> {
  const parsed: AutonomousLogEntry = autonomousLogEntrySchema.parse(entry);
  const targetPath = resolveTargetPath(filePath);
  await mkdir(path.dirname(targetPath), { recursive: true });
  await appendFile(targetPath, `${JSON.stringify(parsed)}\n`, "utf8");
}

/**
 * Reads JSONL log entries newest-first.
 * Returns [] if the file does not exist and silently skips corrupt or schema-invalid lines.
 */
export async function readLogEntries(options?: { limit?: number; filePath?: string }): Promise<AutonomousLogEntry[]> {
  const targetPath = resolveTargetPath(options?.filePath);
  const limit = resolveLimit(options?.limit);

  let raw: string;
  try {
    raw = await readFile(targetPath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return [];
    }
    throw error;
  }

  const parsedEntries: AutonomousLogEntry[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    let json: unknown;
    try {
      json = JSON.parse(trimmed);
    } catch {
      continue;
    }

    const result = autonomousLogEntrySchema.safeParse(json);
    if (result.success) {
      parsedEntries.push(result.data);
    }
  }

  // Reverse first so same-timestamp entries preserve newest-appended order after stable sort.
  parsedEntries.reverse();
  parsedEntries.sort((a, b) => b.at - a.at);

  return parsedEntries.slice(0, limit);
}

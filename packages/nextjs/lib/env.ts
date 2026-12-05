/**
 * Server-side environment validation with zod (docs/ARCHITECTURE.md section 11).
 * SERVER ONLY: never import this from client components (it reads secrets).
 *
 * - Empty strings are treated as "not set".
 * - Network/Uniswap values are required only when USE_MOCKS=false.
 * - Fails with one clear error listing every problem.
 */
import { z } from "zod";
import { isEnsName, normalizeEnsName } from "~~/lib/ens/agent-identity";

const emptyToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

const optionalString = z.preprocess(emptyToUndefined, z.string().optional());
const address = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .regex(/^0x[0-9a-fA-F]{40}$/, "must be a 0x-prefixed 20-byte address")
    .optional(),
);
const boolFlag = (def: boolean) =>
  z
    .preprocess(emptyToUndefined, z.enum(["true", "false"]).default(def ? "true" : "false"))
    .transform(v => v === "true");
const positiveInt = (def?: number) => {
  const base = z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional());
  return def === undefined ? base : base.transform(v => v ?? def);
};

const schema = z
  .object({
    NEXT_PUBLIC_CHAIN_ID: positiveInt(),
    RPC_URL: z.preprocess(emptyToUndefined, z.url().optional()),

    USDC_ADDRESS: address,
    WETH_ADDRESS: address,
    POOL_FEE: positiveInt(),
    QUOTER_V2_ADDRESS: address,
    SWAP_ROUTER_ADDRESS: address,

    MARKET_DATA_PROVIDER: z.preprocess(emptyToUndefined, z.enum(["coingecko"]).default("coingecko")),
    COINGECKO_API_KEY: optionalString,

    LLM_ENABLED: boolFlag(false),
    ANTHROPIC_API_KEY: optionalString,
    LLM_MODEL: z.preprocess(emptyToUndefined, z.string().default("claude-haiku-5-5")),

    AGENT_PRIVATE_KEY: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .regex(/^0x[0-9a-fA-F]{64}$/, "must be a 0x-prefixed 32-byte hex key")
        .optional(),
    ),
    POLL_INTERVAL_S: positiveInt(60),
    COOLDOWN_S: positiveInt(600),
    RUNNER_AGENT_ENS: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .refine(v => isEnsName(v), "must be a valid ENS name (e.g. agent.example.eth)")
        .transform(v => normalizeEnsName(v)!)
        .optional(),
    ),

    USE_MOCKS: boolFlag(false),
  })
  .superRefine((env, ctx) => {
    if (!env.USE_MOCKS) {
      const required = [
        "NEXT_PUBLIC_CHAIN_ID",
        "RPC_URL",
        "USDC_ADDRESS",
        "WETH_ADDRESS",
        "POOL_FEE",
        "QUOTER_V2_ADDRESS",
        "SWAP_ROUTER_ADDRESS",
      ] as const;
      for (const key of required) {
        if (env[key] === undefined) {
          ctx.addIssue({ code: "custom", path: [key], message: "required when USE_MOCKS=false" });
        }
      }
    }
    if (env.LLM_ENABLED && !env.ANTHROPIC_API_KEY) {
      ctx.addIssue({ code: "custom", path: ["ANTHROPIC_API_KEY"], message: "required when LLM_ENABLED=true" });
    }
  });

export type ServerEnv = z.infer<typeof schema>;

/** Thrown by parseServerEnv; carries only invalid/missing variable names, never their values. */
export class EnvConfigError extends Error {
  readonly invalid: readonly string[];

  constructor(invalid: readonly string[], message: string) {
    super(message);
    this.name = "EnvConfigError";
    this.invalid = invalid;
  }
}

/** Parse an env-like object. Throws one Error listing every invalid/missing variable (values are never printed). */
export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = schema.safeParse(source);
  if (!result.success) {
    const invalid = Array.from(
      new Set(result.error.issues.map(i => (i.path.length > 0 ? String(i.path[0]) : "")).filter(Boolean)),
    );
    const lines = result.error.issues.map(i => `  - ${i.path.join(".") || "(env)"}: ${i.message}`);
    throw new EnvConfigError(invalid, `Invalid environment configuration:\n${lines.join("\n")}`);
  }
  return result.data;
}

let cached: ServerEnv | undefined;

/** Validated server env from process.env (cached after first successful parse). */
export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}

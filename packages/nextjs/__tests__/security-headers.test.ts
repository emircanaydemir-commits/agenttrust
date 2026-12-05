import type { NextConfig } from "next";
import { describe, expect, it } from "vitest";
import { SECURITY_HEADERS } from "~~/lib/security-headers";

/**
 * Security finding D3 (headers part). Clickjacking, MIME sniffing and referrer leaks are blocked for every
 * route. A full Content-Security-Policy (script-src, connect-src) is deliberately NOT set: it could break the
 * wallet SDKs, RPC and CoinGecko calls right before the code freeze. See README "Known limitations".
 */
const header = (key: string) => SECURITY_HEADERS.find(h => h.key.toLowerCase() === key.toLowerCase())?.value;

describe("security headers", () => {
  it("block framing (clickjacking) with X-Frame-Options and CSP frame-ancestors", () => {
    expect(header("X-Frame-Options")).toBe("DENY");
    expect(header("Content-Security-Policy")).toBe("frame-ancestors 'none'");
  });

  it("stop MIME sniffing and limit the referrer", () => {
    expect(header("X-Content-Type-Options")).toBe("nosniff");
    expect(header("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });

  it("do not set a full CSP that could block wallets, RPC or market data", () => {
    expect(header("Content-Security-Policy")).not.toMatch(/script-src|connect-src|default-src|style-src/);
  });

  it("are applied to every route by next.config", async () => {
    const config = ((await import("~~/next.config")) as unknown as { default: NextConfig }).default;
    expect(typeof config.headers).toBe("function");
    const rules = await config.headers!();
    expect(rules).toEqual([{ source: "/:path*", headers: [...SECURITY_HEADERS] }]);
  });
});

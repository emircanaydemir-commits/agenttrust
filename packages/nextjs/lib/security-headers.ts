/**
 * Security finding D3 (headers part): response headers for every route, set in next.config.ts.
 * - The site cannot be framed (clickjacking): X-Frame-Options and CSP frame-ancestors.
 * - Browsers do not guess content types: X-Content-Type-Options.
 * - Cross-site requests get only the origin as referrer: Referrer-Policy.
 * A full Content-Security-Policy (script-src, connect-src) is deliberately not set: it could break the wallet
 * SDKs, RPC and CoinGecko calls. See README "Known limitations".
 */
export interface SecurityHeader {
  key: string;
  value: string;
}

export const SECURITY_HEADERS: readonly SecurityHeader[] = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

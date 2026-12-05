import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

/**
 * Security floor for dependencies that serve the app.
 * Next.js <= 16.4.0 has critical advisories (RCE in the image optimizer with SVGs, RCE in `use cache`,
 * Server Actions DoS); 16.4.6 is the first patched 16.4 release we pin to.
 */
const require = createRequire(import.meta.url);

function installedVersion(pkg: string): string {
  const manifest = JSON.parse(readFileSync(require.resolve(`${pkg}/package.json`), "utf8")) as { version: string };
  return manifest.version;
}

function atLeast(version: string, floor: string): boolean {
  const a = version.split("-")[0].split(".").map(Number);
  const b = floor.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return true;
}

describe("dependency security floor", () => {
  it("compares versions correctly", () => {
    expect(atLeast("16.4.6", "16.4.6")).toBe(true);
    expect(atLeast("16.5.0", "16.4.6")).toBe(true);
    expect(atLeast("16.3.8", "16.4.6")).toBe(false);
    expect(atLeast("16.4.0", "16.4.6")).toBe(false);
  });

  // Only `next` is served to users. eslint-config-next is kept on the same version in package.json,
  // but it does not export its package.json, so it is not read here.
  it("next is at least 16.4.6 (past the 16.4.0 advisories)", () => {
    expect(atLeast(installedVersion("next"), "16.4.6")).toBe(true);
  });
});

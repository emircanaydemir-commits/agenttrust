import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Reads the two DaisyUI themes from styles/globals.css and checks WCAG 2.x contrast,
 * so a later colour tweak cannot silently make text or buttons unreadable.
 */
const css = readFileSync(join(__dirname, "..", "styles", "globals.css"), "utf8");

function readTheme(name: "light" | "dark"): Record<string, string> {
  const block = css.match(new RegExp(`@plugin "daisyui/theme" \\{\\s*name: "${name}";([\\s\\S]*?)\\n\\}`))?.[1];
  if (!block) throw new Error(`Theme ${name} not found in globals.css`);
  const colours: Record<string, string> = {};
  for (const [, key, value] of block.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6});/g)) colours[key] = value;
  return colours;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const AA_TEXT = 4.5;
const AA_UI = 3;

describe("contrastRatio", () => {
  it("matches the WCAG reference values", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });
});

describe.each(["light", "dark"] as const)("%s theme", name => {
  const t = readTheme(name);

  it("uses the logo colours: purple #24126b and teal #0bb89d", () => {
    if (name === "light") {
      expect(t.primary).toBe("#24126b");
      expect(t.accent).toBe("#0bb89d");
    } else {
      expect(t.primary).toBe("#0bb89d");
    }
  });

  it.each([
    ["base-content", "base-100"],
    ["base-content", "base-200"],
    ["base-content", "base-300"],
    ["base-content", "secondary"], // active header link uses bg-secondary with body text
    ["primary-content", "primary"],
    ["secondary-content", "secondary"],
    ["accent-content", "accent"],
    ["neutral-content", "neutral"],
    ["info-content", "info"],
    ["success-content", "success"],
    ["warning-content", "warning"],
    ["error-content", "error"],
    ["success", "base-100"], // text-success
    ["warning", "base-100"], // text-warning
    ["error", "base-100"], // text-error, form errors
  ])("%s on %s is readable text (AA 4.5:1)", (fg, bg) => {
    expect(t[fg], `missing --color-${fg}`).toBeDefined();
    expect(t[bg], `missing --color-${bg}`).toBeDefined();
    expect(contrastRatio(t[fg], t[bg])).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each([["base-100"], ["base-200"]])("primary buttons stand out on %s (3:1)", bg => {
    expect(contrastRatio(t.primary, t[bg])).toBeGreaterThanOrEqual(AA_UI);
  });

  it.each([["base-100"], ["base-200"]])("form field borders stand out against %s (WCAG 1.4.11 3:1)", bg => {
    expect(t["field-border"], "missing --color-field-border").toBeDefined();
    expect(t[bg], `missing --color-${bg}`).toBeDefined();
    expect(contrastRatio(t["field-border"], t[bg])).toBeGreaterThanOrEqual(AA_UI);
  });
});

describe("form field border rule", () => {
  it("applies the opaque --color-field-border theme variable to .input, .select, and .textarea", () => {
    expect(css).toMatch(
      /\.input,\s*\.select,\s*\.textarea\s*\{[\s\S]*?border-color:\s*var\(--color-field-border\);[\s\S]*?\}/,
    );
  });
});

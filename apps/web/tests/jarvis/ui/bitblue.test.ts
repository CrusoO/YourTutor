import { describe, expect, it } from "vitest";
import { BIT_BLUE, BITBLUE_CSS, type BitTheme } from "@/lib/jarvis/ui/bitblue";
import { JARVIS_CSS } from "@/lib/jarvis/ui/css";

/** The Bit Blue look: every text and background pair must be readable in both themes, and the layer must stay inside the tutor screen. */
const lum = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
};
const ratio = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};
const PAIRS: Array<[string, (t: BitTheme) => [string, string], number]> = [
  ["body text on a window", (t) => [t.ink, t.surface], 7],
  ["body text on the secondary fill", (t) => [t.ink, t.surface2], 7],
  ["muted text on a window", (t) => [t.muted, t.surface], 4.5],
  ["muted text on the secondary fill", (t) => [t.muted, t.surface2], 4.5],
  ["title bar text", (t) => [t.barText, t.bar], 4.5],
  ["label on an accent button", (t) => [t.accentText, t.accent], 4.5],
  ["accent text on a window", (t) => [t.accent, t.surface], 4.5],
  ["accent text on the secondary fill", (t) => [t.accent, t.surface2], 3],
  ["button border on a window", (t) => [t.edge, t.surface], 3],
  ["Brownie's eyes on its body", (t) => [t.ghostInk, t.ghost], 7],
  ["Brownie's body on the page ground", (t) => [t.ghost, t.ground], 1.5],
  ["text on Brownie's bubble", (t) => [t.ink, t.bub], 7],
  ["text on the learner's bubble", (t) => [t.ink, t.bubYou], 7],
  ["the bubble outline on the page ground", (t) => [t.bubEdge, t.ground], 3],
  ["text on the first subject box", (t) => [t.chipInk, t.chips[0]!], 7],
  ["text on the second subject box", (t) => [t.chipInk, t.chips[1]!], 7],
  ["text on the third subject box", (t) => [t.chipInk, t.chips[2]!], 7],
  ["text on the fourth subject box", (t) => [t.chipInk, t.chips[3]!], 7],
  ["text on the fifth subject box", (t) => [t.chipInk, t.chips[4]!], 7],
  ["text on the page ground", (t) => [t.ink, t.ground], 7],
];

describe("Bit Blue", () => {
  for (const mode of ["light", "dark"] as const)
    for (const [name, pick, min] of PAIRS)
      it(`${mode}: ${name} is at least ${min}:1`, () => {
        const [fg, bg] = pick(BIT_BLUE[mode]);
        expect(ratio(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(min);
      });

  it("only restyles the tutor screen and is light unless dark is chosen", () => {
    expect(JARVIS_CSS.endsWith(BITBLUE_CSS)).toBe(true);
    for (const line of BITBLUE_CSS.split("\n").filter((l) => l.trim() && !l.startsWith("@media") && !l.startsWith("}")))
      expect(line, line.slice(0, 60)).toMatch(/\.jv|body:has\(\.jv\)/);
    expect(BITBLUE_CSS).not.toContain("prefers-color-scheme:dark"); // light is the default; dark only when chosen
    expect(BITBLUE_CSS).toContain(':root[data-theme="dark"] .jv');
  });

  it("loads no font and reaches no other host", () => {
    expect(BITBLUE_CSS).not.toMatch(/@import|url\(|@font-face|https?:/);
  });
});

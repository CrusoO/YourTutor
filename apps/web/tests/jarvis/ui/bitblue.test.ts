import { describe, expect, it } from "vitest";
import { BITBLUE_CSS } from "@/lib/jarvis/ui/bitblue";
import { JARVIS_CSS } from "@/lib/jarvis/ui/css";

/**
 * The tutor screen's look is a layer over the shared tokens (app/tokens.css). It owns no palette, so the contrast of every
 * text and background pair is guaranteed by tests/ui/tokens.test.ts; here we only check that it stays that way.
 */
describe("tutor screen look", () => {
  it("only restyles the tutor screen", () => {
    expect(JARVIS_CSS.endsWith(BITBLUE_CSS)).toBe(true);
    for (const line of BITBLUE_CSS.split("\n").filter((l) => l.trim() && !l.startsWith("@") && !l.startsWith("}")))
      expect(line, line.slice(0, 60)).toMatch(/\.jv|body:has\(\.jv\)/);
  });

  it("reads the shared tokens and follows the theme switch with no palette of its own", () => {
    expect(BITBLUE_CSS).toContain("var(--c-bg)");
    expect(BITBLUE_CSS).toContain("var(--c-accent)");
    expect(BITBLUE_CSS).not.toContain("prefers-color-scheme");
    expect(BITBLUE_CSS).not.toContain("data-theme");
  });

  it("uses the shared fonts: no pixel face and no second text family", () => {
    expect(BITBLUE_CSS).not.toMatch(/Silkscreen|Space Grotesk|Space Mono/);
    expect(BITBLUE_CSS).toContain("var(--ff-heading)");
  });

  it("has no hard offset shadows", () => {
    expect(BITBLUE_CSS).not.toMatch(/box-shadow:\d+px \d+px 0 var/);
  });

  it("loads no font and reaches no other host", () => {
    expect(BITBLUE_CSS).not.toMatch(/@import|url\(|@font-face|https?:/);
  });
});

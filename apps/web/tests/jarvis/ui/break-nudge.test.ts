import { describe, expect, it } from "vitest";
import { copy } from "@/lib/jarvis/copy";
import { BREAK_AFTER_MS, BREAK_AGAIN_MS, shouldNudge } from "@/lib/jarvis/ui/break-nudge";
import { earProblems } from "@/lib/jarvis/ui/ear-style";

describe("the break nudge", () => {
  it("waits for a long stretch, comes once, and comes again only after another long stretch", () => {
    expect(shouldNudge(0, null)).toBe(false);
    expect(shouldNudge(BREAK_AFTER_MS - 1, null)).toBe(false);
    expect(shouldNudge(BREAK_AFTER_MS, null)).toBe(true);
    expect(shouldNudge(BREAK_AFTER_MS + 60_000, BREAK_AFTER_MS)).toBe(false); // just nudged
    expect(shouldNudge(BREAK_AFTER_MS + BREAK_AGAIN_MS - 1, BREAK_AFTER_MS)).toBe(false);
    expect(shouldNudge(BREAK_AFTER_MS + BREAK_AGAIN_MS, BREAK_AFTER_MS)).toBe(true);
  });

  it("comes sooner than three hours, the interval the rules for minors cite", () => {
    expect(BREAK_AFTER_MS).toBeLessThan(3 * 60 * 60 * 1000);
    expect(BREAK_AGAIN_MS).toBeLessThan(3 * 60 * 60 * 1000);
  });

  it("is kind, short and written for the ear, and does not cling", () => {
    const line = copy({ key: "ui.break.nudge" });
    expect(earProblems(line)).toEqual([]);
    expect(line).toMatch(/stretch|water|rest/i);
    expect(line).not.toMatch(/miss you|don't leave|do not leave|come back soon/i);
  });
});

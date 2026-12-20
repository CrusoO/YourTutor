import { describe, expect, it } from "vitest";
import { copy } from "@/lib/jarvis/copy";
import { FAMILIES } from "@/lib/jarvis/families";
import { renderStep } from "@/lib/doubt/steps";
import type { Family } from "@/lib/jarvis/types";

const eq = (FAMILIES as Family[]).find((f) => f.id === "equation")!;
const lines = (text: string) => {
  const lesson = eq.lesson(eq.match(text)!);
  const out: string[] = [];
  for (const s of lesson.steps) if (s.kind === "reveal") for (const b of s.beats) out.push(copy(b.say));
  return out;
};

describe("the check line says it once", () => {
  it("a check step is its own words, with no second sentence tacked on", () => {
    const step = { rule: "substitute_check", args: { values: "14" }, before: "x + 9 = 23", after: "both sides are equal" } as Parameters<typeof renderStep>[0];
    expect(renderStep(step)).toBe("Check: put 14 back into the original. Both sides come to the same number.");
  });

  it("a worked linear equation shows the check once", () => {
    for (const text of ["Solve x + 9 = 23", "Solve 3x + 5 = 26", "Solve 2(3x - 1) = 10"]) {
      const check = lines(text).find((l) => l.startsWith("Check:"));
      expect(check, text).toBeDefined();
      expect(check).toMatch(/Both sides come to the same number\.$/);
      expect(check).not.toMatch(/both sides are equal/i);
    }
  });

  it("a step that changes the equation still shows where it got to", () => {
    const step = { rule: "state_result", args: {}, before: "x + 9 = 23", after: "x = 14" } as Parameters<typeof renderStep>[0];
    expect(renderStep(step)).toBe("So we have the result. x = 14");
  });
});

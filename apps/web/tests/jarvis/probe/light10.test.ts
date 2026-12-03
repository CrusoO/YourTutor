import { describe, expect, it } from "vitest";
import { GAPS, QUESTIONS, gapOf, gapsFound, summary } from "@/lib/jarvis/probe/light10";

describe("Class 10 light check", () => {
  it("has exactly one right choice per question and every wrong choice names a known gap", () => {
    for (const q of QUESTIONS) {
      expect(q.options.filter((o) => !o.gap)).toHaveLength(1);
      for (const o of q.options) if (o.gap) expect(GAPS[o.gap]).toBeDefined();
    }
  });
  it("finds the gap behind a wrong choice and none behind a right one", () => {
    expect(gapOf("reflect", "b")?.id).toBe("light-straight-back");
    expect(gapOf("reflect", "a")).toBeNull();
  });
  it("lists gaps once each, in order", () => {
    const g = gapsFound({ reflect: "b", image: "c", bent: "b" });
    expect(g.map((x) => x.id)).toEqual(["light-straight-back", "image-double-distance", "object-really-bends"]);
  });
  it("says well done when nothing is wrong, and names the gap when something is", () => {
    expect(summary({ reflect: "a", image: "a", bent: "a" })).toMatch(/solid/);
    expect(summary({ reflect: "b", image: "a", bent: "a" })).toMatch(/which way reflected light goes/);
  });
});

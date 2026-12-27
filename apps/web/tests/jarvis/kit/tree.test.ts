import { describe, expect, it } from "vitest";
import { growTree, type TreeSpec } from "@/lib/jarvis/scene/kit/tree";

const SPEC: TreeSpec = {
  seed: 7,
  start: [0, 0, 0],
  dir: [0, -1, 0],
  length: 2,
  radius: 0.1,
  depth: 3,
  children: 3,
  spread: 0.7,
  shrink: 0.6,
  taper: 0.7,
};

describe("kit: growTree (a branching tree grown by rules)", () => {
  it("is deterministic: the same spec gives the same branches", () => {
    expect(growTree(SPEC)).toEqual(growTree(SPEC));
  });
  it("a different seed gives different branches", () => {
    expect(growTree({ ...SPEC, seed: 8 })).not.toEqual(growTree(SPEC));
  });
  it("has one trunk, and each level has the number of branches the rule says", () => {
    const t = growTree(SPEC);
    expect(t.filter((s) => s.depth === 0)).toHaveLength(1);
    expect(t.filter((s) => s.depth === 1)).toHaveLength(3);
    expect(t.filter((s) => s.depth === 3)).toHaveLength(27);
    expect(Math.max(...t.map((s) => s.depth))).toBe(3);
  });
  it("is connected: every branch starts where its parent ends", () => {
    const t = growTree(SPEC);
    t.forEach((s, i) => {
      if (s.parent < 0) return;
      expect(s.parent).toBeLessThan(i);
      const p = t[s.parent];
      s.from.forEach((v, k) => expect(v).toBeCloseTo(p.to[k], 9));
    });
  });
  it("thins and shortens as it branches", () => {
    const t = growTree(SPEC);
    for (const s of t) {
      expect(s.r1).toBeLessThan(s.r0);
      if (s.parent >= 0) {
        expect(s.r0).toBeLessThanOrEqual(t[s.parent].r1 + 1e-9);
        expect(s.length).toBeLessThan(t[s.parent].length);
      }
    }
  });
  it("has no broken numbers", () => {
    for (const s of growTree(SPEC)) [...s.from, ...s.to, s.r0, s.r1, s.length].forEach((v) => expect(Number.isFinite(v)).toBe(true));
  });
  it("refuses a rule that would explode", () => {
    expect(() => growTree({ ...SPEC, depth: 9, children: 4 })).toThrow();
    expect(() => growTree({ ...SPEC, shrink: 1.2 })).toThrow();
  });
});

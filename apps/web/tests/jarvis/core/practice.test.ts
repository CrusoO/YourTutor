import { describe, expect, it } from "vitest";
import { FAMILIES } from "@/lib/jarvis/families";
import { partSay, isAskable } from "@/lib/jarvis/parts";
import { practiceVariant } from "@/lib/jarvis/practice";
import type { Family, FigureSpec, ParsedProblem } from "@/lib/jarvis/types";

const fams = FAMILIES as unknown as Family[] | Record<string, Family>;
const family = (id: string): Family => (Array.isArray(fams) ? fams.find((f) => f.id === id)! : fams[id]);

function read(id: string, text: string): ParsedProblem {
  const p = family(id).match(text);
  if (!p) throw new Error(`not read: ${text}`);
  return p;
}

describe("practiceVariant", () => {
  it.each([
    ["mirror", "A candle is 30 cm in front of a concave mirror with focal length 10 cm. Where does the image form?"],
    ["mirror", "An object is 25 cm from a convex mirror of focal length 15 cm. Find the image distance."],
    ["lens", "An object is 20 cm from a convex lens of focal length 15 cm. Find the image distance."],
    ["lens", "An object is 20 cm from a concave lens of focal length 15 cm. Find the image distance."],
  ])("makes checked optics practice for %s: %s", (id, text) => {
    const p = read(id, text);
    const seen = new Set<string>();
    for (let n = 0; n < 6; n++) {
      const v = practiceVariant(p, n);
      expect(v).not.toBeNull();
      expect(v!.family).toBe(p.family);
      expect(v!.extra?.kind).toBe(p.extra?.kind);
      const f = v!.givens.find((g) => g.symbol === "f")!;
      const u = v!.givens.find((g) => g.symbol === "u")!;
      expect(Math.sign(f.value)).toBe(Math.sign(p.givens.find((g) => g.symbol === "f")!.value)); // same kind of mirror or lens
      expect(Math.abs(u.value)).not.toBeCloseTo(Math.abs(f.value), 3); // never object at F
      expect(u.shown).toMatch(/cm$/);
      expect(family(id).lesson(v!).solution.verified).toBe(true);
      seen.add(`${f.shown}|${u.shown}`);
    }
    expect(seen.size).toBeGreaterThan(3);
  });

  it("makes checked practice for a formula problem and changes the number", () => {
    const p = read("formula", "A car goes 150 km in 3 hours. What is its speed?");
    const v = practiceVariant(p, 0);
    expect(v).not.toBeNull();
    expect(v!.givens[0].shown).not.toBe(p.givens[0].shown);
    expect(family("formula").lesson(v!).solution.verified).toBe(true);
  });

  it("has no variant for unfinished problems", () => {
    const p = read("mirror", "A candle is 30 cm in front of a concave mirror with focal length 10 cm. Where does the image form?");
    expect(practiceVariant({ ...p, missing: [{ key: "f", label: { key: "x" }, unit: "m", displayUnit: "cm", scale: 0.01 }] }, 0)).toBeNull();
  });
});

describe("partSay", () => {
  const mirror: FigureSpec = { id: "mirror", params: { f: 0.1, u: 0.3 }, data: { kind: "convex" } };
  const lens: FigureSpec = { id: "lens", params: { f: 0.1, u: 0.3 }, data: { kind: "concave" } };
  it("explains the parts of a mirror and a lens by kind", () => {
    expect(partSay(mirror, "mirror")).toEqual({ key: "ui.part.mirror.convex" });
    expect(partSay(lens, "lens")).toEqual({ key: "ui.part.lens.concave" });
    expect(partSay(mirror, "pt_F")).toEqual({ key: "ui.part.focus" });
    expect(partSay(mirror, "lbl_C")).toEqual({ key: "ui.part.c" });
    expect(partSay(mirror, "ray1_out")).toEqual({ key: "ui.part.ray1" });
    expect(partSay(mirror, "object")).toEqual({ key: "ui.part.object" });
  });
  it("leaves decoration and unknown figures alone", () => {
    expect(isAskable(mirror, "band")).toBe(false);
    expect(isAskable({ id: "other", params: {} }, "axis")).toBe(false);
    expect(partSay({ id: "relation", params: {} }, "bar-v")).toEqual({ key: "ui.part.bar", params: { sym: "v" } });
  });
});

describe("practiceVariant for equations", () => {
  const solved = (v: ParsedProblem) => {
    const lesson = family("equation").lesson(v);
    expect(lesson.solution.verified).toBe(true);
    return lesson.solution.answers.map((a) => a.value);
  };
  it.each([
    "Solve x + 9 = 23",
    "Solve 3x + 5 = 26",
    "Solve 5x = 35",
    "Solve 7x - 4 = 3x + 12",
    "Solve 2x + 9 = 5x - 6",
    "Solve 3(2x - 1) = 5x + 7",
    "Solve 5(x - 2) = 3(x + 4)",
    "Solve 4(x + 3) = 32",
  ])("makes new whole-number practice that the exact solver checks: %s", (text) => {
    const p = read("equation", text);
    const seen = new Set<string>();
    const before = solved(p);
    for (let n = 0; n < 8; n++) {
      const v = practiceVariant(p, n);
      expect(v, `${text} n=${n}`).not.toBeNull();
      const ans = solved(v!);
      expect(ans).toHaveLength(1);
      expect(Number.isInteger(ans[0])).toBe(true);
      expect(v!.extra?.display).not.toBe(p.extra?.display);
      expect(v!.extra?.kind).toBe("linear_equation");
      seen.add(String(v!.extra?.display));
    }
    expect(seen.size).toBeGreaterThan(3);
    void before;
  });
  it("keeps the shape: a bracket stays a bracket, one step stays one step", () => {
    const bracket = practiceVariant(read("equation", "Solve 3(2x - 1) = 5x + 7"), 0)!;
    expect(String(bracket.extra?.display)).toContain("(");
    const one = practiceVariant(read("equation", "Solve x + 9 = 23"), 0)!;
    expect(JSON.parse(String(one.extra?.json)).lhs).toHaveLength(2);
    expect(JSON.parse(String(one.extra?.json)).rhs.length).toBeLessThanOrEqual(1);
  });
  it("has none for quadratics, systems and arithmetic", () => {
    for (const t of ["Solve x^2 - 5x + 6 = 0", "Solve x + y = 10 and x - y = 2", "What is 12 + 7 * 3"]) {
      const p = family("equation").match(t);
      if (p) expect(practiceVariant(p, 0)).toBeNull();
    }
  });
});

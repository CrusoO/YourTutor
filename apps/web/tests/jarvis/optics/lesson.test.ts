import { describe, expect, it } from "vitest";
import { copyTables } from "@/lib/jarvis/copy";
import { lensFamily } from "@/lib/jarvis/families/lens";
import { mirrorFamily } from "@/lib/jarvis/families/mirror";
import { renderFigure } from "@/lib/jarvis/figures";
import type { Family, FigureState, Lesson, ParsedProblem } from "@/lib/jarvis/types";

function lessonOf(family: Family, text: string): Lesson {
  const p = family.match(text) as ParsedProblem;
  expect(p, text).not.toBeNull();
  return family.lesson(p);
}

function collectKeys(x: unknown, out: Set<string>): void {
  if (Array.isArray(x)) {
    for (const e of x) collectKeys(e, out);
    return;
  }
  if (x && typeof x === "object") {
    const o = x as Record<string, unknown>;
    if (typeof o.key === "string" && ("params" in o || Object.keys(o).length === 1)) out.add(o.key);
    for (const v of Object.values(o)) collectKeys(v, out);
  }
}

const problems: Array<[Family, string]> = [
  [mirrorFamily, "A candle is placed 30 cm in front of a concave mirror of focal length 10 cm."],
  [mirrorFamily, "concave mirror f = 10 cm, u = 15 cm"],
  [mirrorFamily, "concave mirror f = 10 cm, u = 5 cm"],
  [mirrorFamily, "concave mirror f = 10 cm, u = 10 cm"],
  [mirrorFamily, "concave mirror f = 10 cm, u = 20 cm"],
  [mirrorFamily, "concave mirror f = 10 cm, u = 100 cm"],
  [mirrorFamily, "convex mirror f = 10 cm, u = 30 cm"],
  [mirrorFamily, "convex mirror f = 10 cm, u = 3 cm"],
  [lensFamily, "convex lens f = 10 cm, u = 30 cm"],
  [lensFamily, "convex lens f = 10 cm, u = 15 cm"],
  [lensFamily, "convex lens f = 10 cm, u = 5 cm"],
  [lensFamily, "convex lens f = 10 cm, u = 10 cm"],
  [lensFamily, "concave lens f = 10 cm, u = 30 cm"],
  [lensFamily, "concave lens f = 10 cm, u = 2 cm"],
  [mirrorFamily, "An object is 30 cm from a concave mirror and a real image forms at v = 15 cm. Find the focal length."],
  [lensFamily, "A convex lens of focal length 10 cm forms an image at v = 40 cm. Find the object distance."],
  [mirrorFamily, "A 2 cm tall object is 30 cm in front of a concave mirror with f = 10 cm. Find the magnification."],
];

describe("lesson: shape of the guided flow", () => {
  it.each(problems)("%#: %s", (family, text) => {
    const l = lessonOf(family, text);
    const kinds = l.steps.map((s) => s.kind);
    const reverse = l.problem.unknown === "f" || l.problem.unknown === "u";
    expect(kinds).toEqual(reverse ? ["attempt", "reveal", "explore", "recap"] : ["predict", "test", "reveal", "explore", "recap"]);
    expect(l.family).toBe(family.id);
    expect(new Set(l.steps.map((s) => s.id)).size).toBe(l.steps.length);
    expect(l.figure?.id).toBe(family.id);
    expect(l.figure?.drag?.param).toBe("u");
    expect(l.skills.length).toBeGreaterThanOrEqual(3);
  });

  it.each(problems)("%#: every copy key the lesson and its figure use exists", (family, text) => {
    const l = lessonOf(family, text);
    const keys = new Set<string>();
    collectKeys(l.steps, keys);
    collectKeys(l.title, keys);
    collectKeys(l.solution.steps, keys);
    const fs: FigureState = { params: { ...(l.figure?.params ?? {}) }, cues: ["image", "readouts", "band", "focus", "ray1_in", "ray1_out", "ray3_in", "ray3_out"] };
    fs.params.band_from = 0.01;
    fs.params.band_to = 0.05;
    const view = renderFigure(l.figure!, fs);
    collectKeys(view, keys);
    const table = copyTables();
    const missing = [...keys].filter((k) => table[k] === undefined);
    expect(missing).toEqual([]);
  });

  it.each(problems)("%#: the reveal turns the image and readouts on last", (family, text) => {
    const l = lessonOf(family, text);
    const reveal = l.steps.find((s) => s.kind === "reveal");
    if (reveal?.kind !== "reveal") throw new Error("no reveal");
    expect(reveal.beats).toHaveLength(3);
    expect(reveal.beats[0].cues).toContain("ray1_out");
    expect(reveal.beats[1].cues).toContain("ray3_out");
    expect(reveal.beats[2].cues).toEqual(["image", "readouts"]);
    expect(reveal.beats[2].chips.some((c) => c.rule)).toBe(true);
  });

  it.each(problems)("%#: the explore goal is not already won at the start", (family, text) => {
    const l = lessonOf(family, text);
    const ex = l.steps.find((s) => s.kind === "explore");
    if (ex?.kind !== "explore") throw new Error("no explore");
    const view = renderFigure(l.figure!, { params: { ...l.figure!.params }, cues: [] });
    expect(view.predicates[ex.goal.predicate]).toBe(false);
    expect(ex.goal.hints).toHaveLength(3);
    expect(ex.goal.band).toBeDefined();
  });

  it("the explore goal can always be won by dragging inside the allowed range", () => {
    for (const [family, text] of problems) {
      const l = lessonOf(family, text);
      const ex = l.steps.find((s) => s.kind === "explore");
      if (ex?.kind !== "explore") throw new Error("no explore");
      const d = l.figure!.drag!;
      let won = false;
      for (let u = d.min; u <= d.max + 1e-12; u += d.step) {
        const v = renderFigure(l.figure!, { params: { ...l.figure!.params, u }, cues: [] });
        if (v.predicates[ex.goal.predicate]) won = true;
      }
      expect(won, text).toBe(true);
    }
  });

  it("the band lies inside the drag range and contains a winning position", () => {
    for (const [family, text] of problems) {
      const l = lessonOf(family, text);
      const ex = l.steps.find((s) => s.kind === "explore");
      if (ex?.kind !== "explore") throw new Error("no explore");
      const band = ex.goal.band!;
      const d = l.figure!.drag!;
      expect(band.from).toBeGreaterThanOrEqual(d.min - 1e-12);
      expect(band.to).toBeLessThanOrEqual(d.max + 1e-12);
      const mid = (band.from + band.to) / 2;
      const v = renderFigure(l.figure!, { params: { ...l.figure!.params, u: mid }, cues: [] });
      expect(v.predicates[ex.goal.predicate], text).toBe(true);
    }
  });

  it("the goal is picked by where the image starts", () => {
    const goal = (text: string, f: Family = mirrorFamily): string => {
      const l = lessonOf(f, text);
      const ex = l.steps.find((s) => s.kind === "explore");
      return ex?.kind === "explore" ? ex.goal.id : "";
    };
    expect(goal("concave mirror f = 10 cm, u = 5 cm")).toBe("real");
    expect(goal("concave mirror f = 10 cm, u = 10 cm")).toBe("real");
    expect(goal("concave mirror f = 10 cm, u = 15 cm")).toBe("small");
    expect(goal("concave mirror f = 10 cm, u = 30 cm")).toBe("big");
    expect(goal("concave mirror f = 10 cm, u = 20 cm")).toBe("big");
    expect(goal("convex mirror f = 10 cm, u = 30 cm")).toBe("close");
    expect(goal("convex mirror f = 10 cm, u = 2 cm")).toBe("tiny");
    expect(goal("convex lens f = 10 cm, u = 5 cm", lensFamily)).toBe("real");
    expect(goal("concave lens f = 10 cm, u = 30 cm", lensFamily)).toBe("close");
  });
});

describe("solution: verified only when the checks pass", () => {
  const cases: Array<[Family, string, string, number, number]> = [
    // family, text, answer symbol, value (m), magnification
    [mirrorFamily, "concave mirror f = 10 cm, u = 30 cm", "v", 0.15, -0.5],
    [mirrorFamily, "concave mirror f = 10 cm, u = 15 cm", "v", 0.3, -2],
    [mirrorFamily, "concave mirror f = 10 cm, u = 5 cm", "v", -0.1, 2],
    [mirrorFamily, "concave mirror f = 10 cm, u = 20 cm", "v", 0.2, -1],
    [mirrorFamily, "convex mirror f = 10 cm, u = 30 cm", "v", -0.075, 0.25],
    [lensFamily, "convex lens f = 10 cm, u = 30 cm", "v", 0.15, -0.5],
    [lensFamily, "convex lens f = 10 cm, u = 5 cm", "v", -0.1, 2],
    [lensFamily, "concave lens f = 10 cm, u = 30 cm", "v", -0.075, 0.25],
    [mirrorFamily, "concave mirror f = 20 cm, u = 50 cm", "v", 1 / 3, -2 / 3],
  ];
  it.each(cases)("%#: %s", (family, text, symbol, v, m) => {
    const l = lessonOf(family, text);
    const s = l.solution;
    expect(s.verified).toBe(true);
    expect(s.checks.length).toBeGreaterThanOrEqual(4);
    expect(s.checks.every((c) => c.ok)).toBe(true);
    const ans = s.answers.find((a) => a.symbol === symbol);
    expect(ans?.value).toBeCloseTo(v, 9);
    expect(ans?.unit).toBe("m");
    expect(s.answers.find((a) => a.symbol === "m")?.value).toBeCloseTo(m, 9);
    expect(s.steps.length).toBeGreaterThanOrEqual(5);
    expect(s.steps.some((st) => st.math?.includes("1/f = 1/u + 1/v"))).toBe(true);
  });

  it.each([
    [mirrorFamily, "concave mirror f = 10 cm, u = 30 cm", "in front of the mirror", false],
    [mirrorFamily, "concave mirror f = 10 cm, u = 5 cm", "behind the mirror", true],
    [lensFamily, "convex lens f = 10 cm, u = 30 cm", "far side of the lens", false],
    [lensFamily, "concave lens f = 10 cm, u = 30 cm", "same side of the lens as the object", true],
  ])("%#: the sign sentence appears only for a negative image distance (%s)", (family, text, where, minus) => {
    const t = copyTables();
    const step = lessonOf(family, text).solution.steps.find((st) => st.say.key.startsWith("optics.sol.result_v"))!;
    const words = copyTables()[step.say.key];
    expect(t[step.say.key]).toBeTruthy();
    expect(words).toContain(where);
    expect(words.includes("minus sign")).toBe(minus);
  });

  it("the answer is shown in the unit the student typed", () => {
    const l = lessonOf(mirrorFamily, "concave mirror f = 100 mm, u = 300 mm");
    expect(l.solution.answers[0].shown).toBe("150 mm");
    const l2 = lessonOf(mirrorFamily, "concave mirror f = 0.1 m, u = 0.3 m");
    expect(l2.solution.answers[0].shown).toBe("0.15 m");
  });

  it("object at F: no image, still a verified (no-image) solution", () => {
    const s = lessonOf(mirrorFamily, "concave mirror f = 10 cm, u = 10 cm").solution;
    expect(s.verified).toBe(true);
    expect(s.answers).toEqual([]);
    expect(s.checks.map((c) => c.id)).toContain("at_focus");
  });

  it("asking for the magnification puts m first and adds the image height", () => {
    const s = lessonOf(mirrorFamily, "A 2 cm tall object is 30 cm in front of a concave mirror with f = 10 cm. Find the magnification.").solution;
    expect(s.answers[0].symbol).toBe("m");
    expect(s.answers[0].value).toBeCloseTo(-0.5, 9);
    expect(s.answers.find((a) => a.symbol === "h'")?.value).toBeCloseTo(-0.01, 9);
    expect(s.verified).toBe(true);
  });

  it("reverse problems answer with f or u", () => {
    const f = lessonOf(mirrorFamily, "An object is 30 cm from a concave mirror and a real image forms at v = 15 cm. Find the focal length.").solution;
    expect(f.answers[0]).toMatchObject({ symbol: "f", unit: "m", shown: "10 cm" });
    expect(f.answers[0].value).toBeCloseTo(0.1, 9);
    expect(f.verified).toBe(true);
    const u = lessonOf(lensFamily, "A convex lens of focal length 10 cm forms an image at v = 40 cm. Find the object distance.").solution;
    expect(u.answers[0]).toMatchObject({ symbol: "u", shown: "13.33 cm" });
    expect(u.verified).toBe(true);
  });

  it("a virtual image reverse problem solves to a diverging f", () => {
    const l = lessonOf(lensFamily, "An object is 30 cm from a lens and its virtual image is at v = 10 cm. Find f.");
    expect(l.problem.extra?.kind).toBe("concave");
    expect(l.solution.answers[0].value).toBeCloseTo(-0.15, 9);
    expect(l.solution.verified).toBe(true);
  });

  it("the checks have the ids the screen lists", () => {
    const ids = lessonOf(mirrorFamily, "concave mirror f = 10 cm, u = 30 cm").solution.checks.map((c) => c.id);
    expect(ids).toEqual(["mirror_formula", "substitute_back", "units", "sign"]);
    const ids2 = lessonOf(lensFamily, "convex lens f = 10 cm, u = 30 cm").solution.checks.map((c) => c.id);
    expect(ids2[0]).toBe("lens_formula");
  });
});

describe("lesson: reverse problems hide the answer until the reveal", () => {
  it("hides F and C while f is unknown", () => {
    const l = lessonOf(mirrorFamily, "An object is 30 cm from a concave mirror and a real image forms at v = 15 cm. Find the focal length.");
    expect(l.figure?.data?.hidePoints).toBe(1);
    const before = renderFigure(l.figure!, { params: { ...l.figure!.params }, cues: [] });
    const hidden = before.shapes.filter((s) => s.id === "pt_F" || s.id === "lbl_F");
    expect(hidden.length).toBe(2);
    expect(hidden.every((s) => s.cue === "focus")).toBe(true);
    const reveal = l.steps.find((s) => s.kind === "reveal");
    expect(reveal?.kind === "reveal" && reveal.beats[0].cues.includes("focus")).toBe(true);
  });
  it("hides the object while u is unknown", () => {
    const l = lessonOf(lensFamily, "A convex lens of focal length 10 cm forms an image at v = 40 cm. Find the object distance.");
    expect(l.figure?.data?.hideObject).toBe(1);
    const view = renderFigure(l.figure!, { params: { ...l.figure!.params }, cues: [] });
    expect(view.shapes.find((s) => s.id === "object")?.cue).toBe("focus");
  });
});

describe("determinism and privacy", () => {
  it("the same problem always gives the same lesson", () => {
    const a = lessonOf(mirrorFamily, "concave mirror f = 10 cm, u = 30 cm");
    const b = lessonOf(mirrorFamily, "concave mirror f = 10 cm, u = 30 cm");
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
  it("the lesson never contains the typed text", () => {
    const text = "My secret candle problem: concave mirror f = 10 cm, u = 30 cm";
    const l = lessonOf(mirrorFamily, text);
    expect(JSON.stringify(l)).not.toContain("secret");
  });
});

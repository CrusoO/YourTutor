import { describe, expect, it } from "vitest";
import { lensFamily } from "@/lib/jarvis/families/lens";
import { mirrorFamily } from "@/lib/jarvis/families/mirror";
import { MISCONCEPTIONS, SKILLS } from "@/lib/jarvis/diagnosis/registry";
import { copyTables } from "@/lib/jarvis/copy";
import type { Family, Lesson, ParsedProblem } from "@/lib/jarvis/types";

function lessonOf(family: Family, text: string): Lesson {
  const p = family.match(text) as ParsedProblem;
  expect(p).not.toBeNull();
  return family.lesson(p);
}

// [problem, choice, expected correct, expected misconception]
type Row = [string, string, boolean, string | undefined];

const MC = "concave mirror f = 10 cm, u = ";
const CX = "convex mirror f = 10 cm, u = ";
const LC = "convex lens f = 10 cm, u = ";
const LD = "concave lens f = 10 cm, u = ";

const mirrorRows: Row[] = [
  // object beyond C: image between F and C
  [MC + "30 cm", "FC", true, undefined],
  [MC + "30 cm", "behind", false, "JV.MIRROR.IMAGE_BEHIND"],
  [MC + "30 cm", "PF", false, "JV.MIRROR.IMAGE_NEAR_POLE"],
  [MC + "30 cm", "beyond", false, "JV.MIRROR.IMAGE_BEYOND_C"],
  [MC + "30 cm", "none", false, "JV.OPT.NO_IMAGE_EXPECTED"],
  // object between F and C: image beyond C
  [MC + "15 cm", "beyond", true, undefined],
  [MC + "15 cm", "FC", false, "JV.MIRROR.IMAGE_BETWEEN_F_C"],
  [MC + "15 cm", "PF", false, "JV.MIRROR.IMAGE_NEAR_POLE"],
  [MC + "15 cm", "behind", false, "JV.MIRROR.IMAGE_BEHIND"],
  [MC + "15 cm", "none", false, "JV.OPT.NO_IMAGE_EXPECTED"],
  // object inside F: virtual image behind the mirror
  [MC + "5 cm", "behind", true, undefined],
  [MC + "5 cm", "PF", false, "JV.MIRROR.REAL_FOR_CLOSE_OBJECT"],
  [MC + "5 cm", "FC", false, "JV.MIRROR.REAL_FOR_CLOSE_OBJECT"],
  [MC + "5 cm", "beyond", false, "JV.MIRROR.REAL_FOR_CLOSE_OBJECT"],
  [MC + "5 cm", "none", false, "JV.OPT.NO_IMAGE_EXPECTED"],
  // object at F: no image
  [MC + "10 cm", "none", true, undefined],
  [MC + "10 cm", "behind", false, "JV.OPT.IMAGE_AT_FOCUS"],
  [MC + "10 cm", "PF", false, "JV.OPT.IMAGE_AT_FOCUS"],
  [MC + "10 cm", "FC", false, "JV.OPT.IMAGE_AT_FOCUS"],
  [MC + "10 cm", "beyond", false, "JV.OPT.IMAGE_AT_FOCUS"],
  // object at C: image at C, so either neighbouring zone is accepted
  [MC + "20 cm", "FC", true, undefined],
  [MC + "20 cm", "beyond", true, undefined],
  [MC + "20 cm", "behind", false, "JV.MIRROR.IMAGE_BEHIND"],
  [MC + "20 cm", "PF", false, "JV.MIRROR.IMAGE_NEAR_POLE"],
  [MC + "20 cm", "none", false, "JV.OPT.NO_IMAGE_EXPECTED"],
  // convex mirror: always behind, between P and F
  [CX + "30 cm", "behindPF", true, undefined],
  [CX + "30 cm", "front", false, "JV.MIRROR.CONVEX_REAL_IMAGE"],
  [CX + "30 cm", "behindFar", false, "JV.MIRROR.CONVEX_IMAGE_BEYOND_F"],
  [CX + "30 cm", "none", false, "JV.OPT.NO_IMAGE_EXPECTED"],
  [CX + "10 cm", "behindPF", true, undefined],
  [CX + "10 cm", "front", false, "JV.MIRROR.CONVEX_REAL_IMAGE"],
  [CX + "4 cm", "behindPF", true, undefined],
  [CX + "4 cm", "behindFar", false, "JV.MIRROR.CONVEX_IMAGE_BEYOND_F"],
];

const lensRows: Row[] = [
  [LC + "30 cm", "F2F", true, undefined],
  [LC + "30 cm", "same", false, "JV.LENS.IMAGE_SAME_SIDE"],
  [LC + "30 cm", "lensF", false, "JV.LENS.IMAGE_NEAR_LENS"],
  [LC + "30 cm", "beyond2F", false, "JV.LENS.IMAGE_BEYOND_2F"],
  [LC + "30 cm", "none", false, "JV.OPT.NO_IMAGE_EXPECTED"],
  [LC + "15 cm", "beyond2F", true, undefined],
  [LC + "15 cm", "F2F", false, "JV.LENS.IMAGE_BETWEEN_F_2F"],
  [LC + "15 cm", "lensF", false, "JV.LENS.IMAGE_NEAR_LENS"],
  [LC + "15 cm", "same", false, "JV.LENS.IMAGE_SAME_SIDE"],
  [LC + "5 cm", "same", true, undefined],
  [LC + "5 cm", "lensF", false, "JV.LENS.REAL_FOR_CLOSE_OBJECT"],
  [LC + "5 cm", "F2F", false, "JV.LENS.REAL_FOR_CLOSE_OBJECT"],
  [LC + "5 cm", "beyond2F", false, "JV.LENS.REAL_FOR_CLOSE_OBJECT"],
  [LC + "10 cm", "none", true, undefined],
  [LC + "10 cm", "same", false, "JV.OPT.IMAGE_AT_FOCUS"],
  [LC + "10 cm", "F2F", false, "JV.OPT.IMAGE_AT_FOCUS"],
  [LC + "20 cm", "F2F", true, undefined],
  [LC + "20 cm", "beyond2F", true, undefined],
  [LC + "20 cm", "lensF", false, "JV.LENS.IMAGE_NEAR_LENS"],
  [LD + "30 cm", "nearLens", true, undefined],
  [LD + "30 cm", "farSide", false, "JV.LENS.DIVERGING_REAL_IMAGE"],
  [LD + "30 cm", "beyondF", false, "JV.LENS.DIVERGING_IMAGE_BEYOND_F"],
  [LD + "30 cm", "none", false, "JV.OPT.NO_IMAGE_EXPECTED"],
  [LD + "10 cm", "nearLens", true, undefined],
  [LD + "10 cm", "farSide", false, "JV.LENS.DIVERGING_REAL_IMAGE"],
];

function check(family: Family, rows: Row[]): void {
  it.each(rows)("%s: choose %s -> correct=%s, %s", (text, choice, correct, mis) => {
    const lesson = lessonOf(family, text);
    const d = family.diagnose(lesson, "predict", choice);
    expect(d.correct).toBe(correct);
    expect(d.misconception).toBe(mis);
    expect(d.skill).toBe("JV.OPT.IMAGE_WHERE");
    if (mis) {
      expect(MISCONCEPTIONS[mis]?.skill).toBe("JV.OPT.IMAGE_WHERE");
      expect(d.feedback).toEqual(MISCONCEPTIONS[mis].say);
    } else {
      expect(d.feedback).toBeUndefined();
    }
  });
}

describe("diagnose: predicting where the image forms (mirrors)", () => check(mirrorFamily, mirrorRows));
describe("diagnose: predicting where the image forms (lenses)", () => check(lensFamily, lensRows));

describe("diagnose: the parallel-ray test", () => {
  const rows: Array<[Family, string, string, boolean, string | undefined]> = [
    [mirrorFamily, MC + "30 cm", "through_f", true, undefined],
    [mirrorFamily, MC + "30 cm", "back", false, "JV.RAY.RETRACES"],
    [mirrorFamily, MC + "30 cm", "parallel", false, "JV.RAY.NO_BEND"],
    [mirrorFamily, CX + "30 cm", "from_f", true, undefined],
    [mirrorFamily, CX + "30 cm", "through_f", false, "JV.RAY.DIVERGING_CONVERGES"],
    [mirrorFamily, CX + "30 cm", "back", false, "JV.RAY.RETRACES"],
    [mirrorFamily, CX + "30 cm", "parallel", false, "JV.RAY.NO_BEND"],
    [lensFamily, LC + "30 cm", "through_f", true, undefined],
    [lensFamily, LC + "30 cm", "away", false, "JV.RAY.BENDS_AWAY"],
    [lensFamily, LC + "30 cm", "parallel", false, "JV.RAY.NO_BEND"],
    [lensFamily, LD + "30 cm", "from_f", true, undefined],
    [lensFamily, LD + "30 cm", "through_f", false, "JV.RAY.DIVERGING_CONVERGES"],
    [lensFamily, LD + "30 cm", "parallel", false, "JV.RAY.NO_BEND"],
  ];
  it.each(rows)("%#: %s choose %s", (family, text, choice, correct, mis) => {
    const d = family.diagnose(lessonOf(family, text), "test", choice);
    expect(d.correct).toBe(correct);
    expect(d.misconception).toBe(mis);
    expect(d.skill).toBe("JV.OPT.PARALLEL_RAY");
  });
  it("every test choice offered has a way to be graded", () => {
    for (const [family, text] of [
      [mirrorFamily, MC + "30 cm"],
      [mirrorFamily, CX + "30 cm"],
      [lensFamily, LC + "30 cm"],
      [lensFamily, LD + "30 cm"],
    ] as Array<[Family, string]>) {
      const lesson = lessonOf(family, text);
      const step = lesson.steps.find((s) => s.kind === "test");
      if (step?.kind !== "test") throw new Error("no test step");
      const results = step.choices.map((c) => family.diagnose(lesson, "test", c.id).correct);
      expect(results.filter(Boolean)).toHaveLength(1);
    }
  });
});

describe("diagnose: typing a number (reverse problems)", () => {
  const text = "An object is 30 cm from a concave mirror and a real image forms at v = 15 cm. Find the focal length.";
  const lesson = lessonOf(mirrorFamily, text);
  it("starts with an attempt step", () => {
    expect(lesson.steps[0].kind).toBe("attempt");
  });
  it.each([
    [0.1, true, undefined],
    [0.1005, true, undefined],
    [0.098, true, undefined],
    [-0.1, false, "JV.OPT.SIGN_FLIPPED"],
    [0.001, false, "JV.OPT.NOT_INVERTED"],
    [0.5, false, undefined],
    [0, false, undefined],
  ])("answer %s (SI metres)", (value, correct, mis) => {
    const d = mirrorFamily.diagnose(lesson, "attempt", value);
    expect(d.correct).toBe(correct);
    expect(d.misconception).toBe(mis);
    expect(d.skill).toBe("JV.OPT.FORMULA");
  });
  it("a non-number is never correct", () => {
    expect(mirrorFamily.diagnose(lesson, "attempt", Number.NaN).correct).toBe(false);
  });
  it("finding u grades u", () => {
    const l = lessonOf(mirrorFamily, "A concave mirror of focal length 10 cm forms a real image at v = 30 cm. How far is the object?");
    expect(mirrorFamily.diagnose(l, "attempt", 0.15).correct).toBe(true);
    expect(mirrorFamily.diagnose(l, "attempt", 0.3).correct).toBe(false);
  });
  it("an unknown step id throws", () => {
    expect(() => mirrorFamily.diagnose(lesson, "nope", "x")).toThrow();
  });
});

describe("diagnose: registry and copy", () => {
  it("every optics skill and mistake is in the registry with copy", () => {
    const table = copyTables();
    for (const [id, row] of Object.entries(MISCONCEPTIONS)) {
      if (!id.startsWith("JV.OPT") && !id.startsWith("JV.MIRROR") && !id.startsWith("JV.LENS") && !id.startsWith("JV.RAY")) continue;
      expect(table[row.say.key], id).toBeTruthy();
      expect(SKILLS[row.skill], id).toBeDefined();
    }
    for (const s of ["JV.OPT.IMAGE_WHERE", "JV.OPT.PARALLEL_RAY", "JV.OPT.IMAGE_SIZE", "JV.OPT.FORMULA"]) {
      expect(table[SKILLS[s].key]).toBeTruthy();
    }
  });
  it("the mistakes named in the brief all exist", () => {
    for (const id of [
      "JV.MIRROR.IMAGE_BEHIND",
      "JV.MIRROR.IMAGE_NEAR_POLE",
      "JV.MIRROR.IMAGE_BETWEEN_F_C",
      "JV.MIRROR.IMAGE_BEYOND_C",
      "JV.MIRROR.REAL_FOR_CLOSE_OBJECT",
      "JV.OPT.NO_IMAGE_EXPECTED",
      "JV.RAY.RETRACES",
      "JV.RAY.NO_BEND",
    ]) {
      expect(MISCONCEPTIONS[id]).toBeDefined();
    }
  });
  it("no student-facing line says wrong outright", () => {
    const table = copyTables();
    for (const [k, text] of Object.entries(table)) {
      if (!k.startsWith("optics.mis.") && !k.startsWith("session.")) continue;
      expect(text.toLowerCase(), k).not.toMatch(/\bwrong\b|\bincorrect\b|\bstupid\b/);
    }
  });
});

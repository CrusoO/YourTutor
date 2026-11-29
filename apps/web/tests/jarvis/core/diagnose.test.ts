import { describe, expect, it } from "vitest";
import { equationFamily } from "@/lib/jarvis/families/equation";
import { formulaFamily } from "@/lib/jarvis/families/formula";
import { isKnownMisconception, MISCONCEPTIONS, SKILLS } from "@/lib/jarvis/diagnosis/registry";
import { copyTables } from "@/lib/jarvis/copy";
import type { Family } from "@/lib/jarvis/types";

function lessonOf(family: Family, text: string) {
  const p = family.match(text);
  expect(p, text).not.toBeNull();
  return family.lesson(p!);
}

describe("registry", () => {
  it("every general misconception has copy and a known skill", () => {
    const t = copyTables();
    for (const [id, m] of Object.entries(MISCONCEPTIONS)) {
      if (!id.startsWith("JV.GEN.")) continue;
      expect(t[m.say.key], id).toBeTruthy();
      expect(SKILLS[m.skill], `${id} -> ${m.skill}`).toBeDefined();
      expect(t[SKILLS[m.skill].key]).toBeTruthy();
    }
  });
  it("knows its ids", () => {
    expect(isKnownMisconception("JV.GEN.UNIT_SLIP")).toBe(true);
    expect(isKnownMisconception("JV.GEN.NOPE")).toBe(false);
  });
});

describe("formula: speed from 100 m in 10 s (answer 10)", () => {
  const l = lessonOf(formulaFamily, "A car travels 100 m in 10 s. Find the speed.");
  const d = (x: number | string) => formulaFamily.diagnose(l, "attempt", x);
  const cases: [number, boolean, string | undefined][] = [
    [10, true, undefined],
    [10.04, true, undefined],
    [9.97, true, undefined],
    [0.1, false, "JV.GEN.INVERTED"],
    [1000, false, "JV.GEN.UNIT_SLIP"],
    [1, false, "JV.GEN.UNIT_SLIP"],
    [100000, false, "JV.GEN.UNIT_SLIP"],
    [36, false, "JV.GEN.UNIT_SLIP"],
    [110, false, "JV.GEN.WRONG_OPERATION"],
    [90, false, "JV.GEN.WRONG_OPERATION"],
    [20, false, "JV.GEN.FACTOR_OF_TWO"],
    [5, false, "JV.GEN.FACTOR_OF_TWO"],
    [-10, false, "JV.GEN.SIGN_ERROR"],
    [10.8, false, "JV.GEN.ARITH_SLIP"],
    [9.3, false, "JV.GEN.ARITH_SLIP"],
    [7, false, undefined],
    [0, false, undefined],
    [Number.NaN, false, undefined],
    [Number.POSITIVE_INFINITY, false, undefined],
  ];
  it.each(cases)("attempt %s", (x, correct, mis) => {
    const r = d(x);
    expect(r.correct).toBe(correct);
    expect(r.misconception).toBe(mis);
    if (mis) {
      expect(r.feedback?.key).toBe(MISCONCEPTIONS[mis].say.key);
      expect(r.skill).toBe(MISCONCEPTIONS[mis].skill);
    }
  });
  it("a non-number answer is not marked right", () => {
    expect(d("x").correct).toBe(false);
  });
  it("other steps are not graded as attempts", () => {
    expect(formulaFamily.diagnose(l, "explore", 10).correct).toBe(false);
  });
});

describe("formula: forgot to convert units", () => {
  const l = lessonOf(formulaFamily, "A snail moves 30 cm in 10 s. Find the speed.");
  it("the right answer is in SI", () => {
    expect(l.solution.answers[0].value).toBeCloseTo(0.03);
    expect(formulaFamily.diagnose(l, "attempt", 0.03).correct).toBe(true);
  });
  it("30/10 = 3 uses the typed number", () => {
    expect(formulaFamily.diagnose(l, "attempt", 3).misconception).toBe("JV.GEN.NO_CONVERT");
  });
  it("0.3 is a power of ten away", () => {
    expect(formulaFamily.diagnose(l, "attempt", 0.3).misconception).toBe("JV.GEN.UNIT_SLIP");
  });
  it("a slip in km/h conversion is a unit factor", () => {
    expect(formulaFamily.diagnose(l, "attempt", 0.03 * 3.6).misconception).toBe("JV.GEN.UNIT_SLIP");
  });
});

describe("formula: kinetic energy of 2 kg at 3 m/s (answer 9)", () => {
  const l = lessonOf(formulaFamily, "Find the kinetic energy of a 2 kg mass moving at 3 m/s");
  const d = (x: number) => formulaFamily.diagnose(l, "attempt", x);
  it("correct", () => expect(d(9).correct).toBe(true));
  it("forgot to square", () => expect(d(3).misconception).toBe("JV.GEN.POWER_SLIP"));
  it("forgot the half", () => {
    const l2 = lessonOf(formulaFamily, "Find the kinetic energy of a 5 kg mass moving at 2 m/s");
    expect(formulaFamily.diagnose(l2, "attempt", 20).misconception).toBe("JV.GEN.FACTOR_OF_TWO");
  });
  it("numbers swapped", () => expect(d(6).misconception).toBe("JV.GEN.SWAPPED_ROLES"));
  it("half of the answer", () => expect(d(4.5).misconception).toBe("JV.GEN.FACTOR_OF_TWO"));
});

describe("equation: 2x + 3 = 11 (x = 4)", () => {
  const l = lessonOf(equationFamily, "2x + 3 = 11");
  const d = (x: number) => equationFamily.diagnose(l, "attempt", x);
  const cases: [number, boolean, string | undefined][] = [
    [4, true, undefined],
    [8, false, "JV.GEN.NO_DIVIDE"],
    [-4, false, "JV.GEN.SIGN_ERROR"],
    [16, false, "JV.GEN.EQ_WRONG_INVERSE"],
    [7, false, "JV.GEN.EQ_WRONG_INVERSE"],
    [0.25, false, "JV.GEN.INVERTED"],
    [4.2, false, "JV.GEN.ARITH_SLIP"],
    [40, false, "JV.GEN.UNIT_SLIP"],
    [123, false, undefined],
  ];
  it.each(cases)("attempt %s", (x, correct, mis) => {
    const r = d(x);
    expect(r.correct).toBe(correct);
    expect(r.misconception).toBe(mis);
  });
});

describe("equation: x^2 - 5x + 6 = 0 (x = 2 or 3)", () => {
  const l = lessonOf(equationFamily, "x^2 - 5x + 6 = 0");
  const d = (x: number) => equationFamily.diagnose(l, "attempt", x);
  it("either root is right and the lesson says there is another", () => {
    for (const x of [2, 3]) {
      const r = d(x);
      expect(r.correct).toBe(true);
      expect(r.feedback?.key).toBe("equation.more_roots");
    }
  });
  it("sign error on a root", () => {
    expect(d(-2).misconception).toBe("JV.GEN.SIGN_ERROR");
    expect(d(-3).misconception).toBe("JV.GEN.SIGN_ERROR");
  });
  it("a value that is not a root", () => {
    expect(d(4).correct).toBe(false);
  });
  it("the one-root mistake is in the library", () => {
    expect(isKnownMisconception("JV.GEN.ONE_ROOT")).toBe(true);
  });
});

describe("equation: a pair", () => {
  const l = lessonOf(equationFamily, "x + y = 5, x - y = 1");
  const d = (x: number) => equationFamily.diagnose(l, "attempt", x);
  it("x = 3", () => expect(d(3).correct).toBe(true));
  it("giving y instead of x", () => expect(d(2).misconception).toBe("JV.GEN.SWAPPED_UNKNOWN"));
  it("sign", () => expect(d(-3).misconception).toBe("JV.GEN.SIGN_ERROR"));
});

describe("equation: arithmetic", () => {
  const l = lessonOf(equationFamily, "2*(3+4)");
  it("14", () => expect(equationFamily.diagnose(l, "attempt", 14).correct).toBe(true));
  it("1.4", () => expect(equationFamily.diagnose(l, "attempt", 1.4).misconception).toBe("JV.GEN.UNIT_SLIP"));
  it("-14", () => expect(equationFamily.diagnose(l, "attempt", -14).misconception).toBe("JV.GEN.SIGN_ERROR"));
});

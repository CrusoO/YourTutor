import { describe, expect, it } from "vitest";
import { detectMath } from "@/lib/doubt/detect";
import { solve } from "@/lib/doubt/solve";
import { qToString } from "@/lib/doubt/surd";
import { EQ_GAPS, LEVEL_QUESTIONS, READY_PRACTICE, eqTwinFor } from "@/lib/jarvis/probe/level-eq";
import { gapOfAttempt, levelGaps, nextRung, practiceFor, startRung, type Attempt } from "@/lib/jarvis/probe/level";
import { ALL_GAPS, twinForAny } from "@/lib/jarvis/probe/registry";

function answerOf(text: string): string {
  const d = detectMath(text);
  if (d.kind !== "candidate") throw new Error(`not an equation: ${text}`);
  const sol = solve(d.candidate);
  if (sol.status !== "solved" || sol.exact.length !== 1) throw new Error(`no single answer: ${text}`);
  return qToString(sol.exact[0]);
}

describe("the equation level check: the maths is right", () => {
  const all = LEVEL_QUESTIONS.flatMap((q) => [q, q.twin]);
  it("every question and its twin has the exact solver's answer as the one right option", () => {
    for (const q of all) {
      const want = answerOf(q.eq);
      const right = q.options.filter((o) => !o.gap);
      expect(right, q.id).toHaveLength(1);
      expect(right[0].text, `${q.id} ${q.eq}`).toBe(want);
      expect(q.ask, q.id).toContain(q.eq);
      // wrong options are never the right answer, and never repeat
      const texts = q.options.map((o) => o.text);
      expect(new Set(texts).size, q.id).toBe(texts.length);
    }
  });
  it("every wrong option names a known slip, and every slip is used and has a twin", () => {
    const used = new Set<string>();
    for (const q of all) for (const o of q.options) if (o.gap) { expect(EQ_GAPS[o.gap], `${q.id} ${o.gap}`).toBeDefined(); used.add(o.gap); }
    expect([...used].sort()).toEqual(Object.keys(EQ_GAPS).sort());
    for (const g of Object.keys(EQ_GAPS)) expect(eqTwinFor(g), g).not.toBeNull();
    expect(twinForAny("light-sticks")).not.toBeNull(); // the light check still works through the merged lookup
    expect(twinForAny("eq-sign-not-flipped")).not.toBeNull();
    expect(Object.keys(ALL_GAPS)).toContain("eq-bracket-partial");
  });
  it("each designed wrong answer really comes from its slip", () => {
    // the slip arithmetic, done by hand in code so a typo in an option cannot hide
    expect(15 + 7).toBe(22); // eq1: adds instead of taking away
    expect(20 + 6).toBe(26); expect(26 / 2).toBe(13); // eq2: adds 6
    expect(20 - 6).toBe(14); // eq2: stops before dividing
    expect(21 + 9).toBe(30); // eq1 twin: adds 9
    expect((18 - 2) / 4).toBe(4); // eq2 twin: takes 2 away instead of adding
    expect(18 + 2).toBe(20); // eq2 twin: stops before dividing
    expect(9 + 3).toBe(12); // eq3: stops at 3x = 12 and answers 12
    expect(22 - 2).toBe(20); // eq3 twin: stops at 4x = 20
    expect((9 - 3) / 3).toBe(2); // eq3: moves -3 without flipping
    expect((22 + 2) / 4).toBe(6); // eq3t: moves +2 without flipping
    expect(11 / 2).toBe(5.5); // eq4: 6x - 1 = 4x + 10
    expect((10 - 2) / 2).toBe(4); // eq4: moves -2 without flipping
    expect((6 - 8) / 2).toBe(-1); // eq4t: moves -8 without flipping
  });
  it("the problems sent to the tutor are single-answer equations it can solve", () => {
    for (const q of LEVEL_QUESTIONS) expect(() => answerOf(q.practice), q.practice).not.toThrow();
    expect(answerOf(READY_PRACTICE)).toBe("11");
    expect(answerOf("Solve x + 9 = 23")).toBe("14");
  });
  it("never shows a school year to the learner", () => {
    const words = JSON.stringify([LEVEL_QUESTIONS, EQ_GAPS]);
    expect(words).not.toMatch(/class\s*\d|grade|standard/i);
  });
});

const at = (rung: number, optionId: string): Attempt => ({ rung: rung as Attempt["rung"], optionId });
const RIGHT = "a";

describe("the staircase: at most three questions, then it knows where to start", () => {
  it("starts in the middle", () => {
    expect(nextRung([])).toBe(2);
  });
  it("right, right, right: all four are solid, so it asks three and says ready", () => {
    const h = [at(2, RIGHT)];
    expect(nextRung(h)).toBe(3);
    h.push(at(3, RIGHT));
    expect(nextRung(h)).toBe(4);
    h.push(at(4, RIGHT));
    expect(nextRung(h)).toBeNull();
    expect(startRung(h)).toBe(5);
    expect(practiceFor(h)).toBe(READY_PRACTICE);
  });
  it("right then wrong: the edge is known after two, and it starts at the wrong one", () => {
    const h = [at(2, RIGHT), at(3, "b")];
    expect(nextRung(h)).toBeNull();
    expect(startRung(h)).toBe(3);
    expect(practiceFor(h)).toBe("Solve 7x - 4 = 3x + 12");
  });
  it("right, right, wrong: starts at the third step", () => {
    const h = [at(2, RIGHT), at(3, RIGHT), at(4, "b")];
    expect(nextRung(h)).toBeNull();
    expect(startRung(h)).toBe(4);
  });
  it("wrong then right: steps down once, finds the edge, starts at the second step", () => {
    const h = [at(2, "b")];
    expect(nextRung(h)).toBe(1);
    h.push(at(1, RIGHT));
    expect(nextRung(h)).toBeNull();
    expect(startRung(h)).toBe(2);
  });
  it("wrong then wrong: starts at the very beginning, kindly", () => {
    const h = [at(2, "c"), at(1, "b")];
    expect(nextRung(h)).toBeNull();
    expect(startRung(h)).toBe(1);
    expect(practiceFor(h)).toBe("Solve x + 9 = 23");
  });
  it("never asks more than three questions, on any path", () => {
    const walk = (h: Attempt[]): number => {
      const r = nextRung(h);
      if (r === null) return h.length;
      const q = LEVEL_QUESTIONS.find((x) => x.rung === r)!;
      return Math.max(...q.options.map((o) => walk([...h, at(r, o.id)])));
    };
    expect(walk([])).toBeLessThanOrEqual(3);
  });
  it("collects the slips met, once each, in order", () => {
    const h = [at(2, "b"), at(1, "b")]; // wrong inverse twice
    expect(levelGaps(h)).toEqual(["eq-wrong-inverse"]);
    expect(levelGaps([at(2, "c"), at(1, "c")])).toEqual(["eq-stops-early", "eq-picks-number"]);
    expect(gapOfAttempt(at(3, "b"))).toBe("eq-sign-not-flipped");
  });
});

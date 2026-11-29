import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_BKT, posterior } from "@/lib/offline/bkt";
import {
  LEARNER_KEY,
  applyLearn,
  emptyLearner,
  finishLesson,
  levelOf,
  loadLearner,
  nextFocus,
  resetLearner,
  saveLearner,
  summary,
} from "@/lib/jarvis/learner";
import type { Diagnosis, LearnerState } from "@/lib/jarvis/types";

const good = (skill: string): Diagnosis => ({ correct: true, skill });
const bad = (skill: string, misconception?: string): Diagnosis => ({ correct: false, skill, ...(misconception ? { misconception } : {}) });

describe("applyLearn", () => {
  it("starts empty", () => {
    expect(emptyLearner()).toEqual({ v: 1, skills: {}, mistakes: {}, lessons: 0 });
  });
  it("one BKT update for a right answer", () => {
    const s = applyLearn(emptyLearner(), good("JV.OPT.IMAGE_WHERE"), 0);
    expect(s.skills["JV.OPT.IMAGE_WHERE"].n).toBe(1);
    expect(s.skills["JV.OPT.IMAGE_WHERE"].p).toBeCloseTo(posterior(DEFAULT_BKT.p_init, true, DEFAULT_BKT), 12);
    expect(s.skills["JV.OPT.IMAGE_WHERE"].p).toBeGreaterThan(DEFAULT_BKT.p_init);
  });
  it("one BKT update for a wrong answer, and it counts the mistake", () => {
    const s = applyLearn(emptyLearner(), bad("JV.OPT.IMAGE_WHERE", "JV.MIRROR.IMAGE_BEHIND"), 0);
    expect(s.skills["JV.OPT.IMAGE_WHERE"].p).toBeCloseTo(posterior(DEFAULT_BKT.p_init, false, DEFAULT_BKT), 12);
    expect(s.mistakes).toEqual({ "JV.MIRROR.IMAGE_BEHIND": 1 });
  });
  it("a wrong answer without a named misconception adds no mistake", () => {
    expect(applyLearn(emptyLearner(), bad("S"), 0).mistakes).toEqual({});
  });
  it("the same mistake twice is counted twice", () => {
    let s = emptyLearner();
    s = applyLearn(s, bad("S", "M"), 0);
    s = applyLearn(s, bad("S", "M"), 0);
    expect(s.mistakes.M).toBe(2);
    expect(s.skills.S.n).toBe(2);
  });
  it("two hints turn a right answer into not-mastered evidence", () => {
    const hinted = applyLearn(emptyLearner(), good("S"), 2);
    const wrong = applyLearn(emptyLearner(), bad("S"), 0);
    expect(hinted.skills.S.p).toBeCloseTo(wrong.skills.S.p, 12);
    expect(hinted.mistakes).toEqual({});
  });
  it("one hint still counts as a right answer", () => {
    const one = applyLearn(emptyLearner(), good("S"), 1);
    const none = applyLearn(emptyLearner(), good("S"), 0);
    expect(one.skills.S.p).toBeCloseTo(none.skills.S.p, 12);
  });
  it.each([2, 3, 5])("hintsUsed %s on a win is not-mastered evidence", (h) => {
    expect(applyLearn(emptyLearner(), good("S"), h).skills.S.p).toBeLessThan(applyLearn(emptyLearner(), good("S"), 0).skills.S.p);
  });
  it("is pure: the old state is untouched", () => {
    const a = emptyLearner();
    const snap = JSON.stringify(a);
    applyLearn(a, bad("S", "M"), 0);
    expect(JSON.stringify(a)).toBe(snap);
  });
  it("keeps other skills and counts lessons separately", () => {
    let s = applyLearn(emptyLearner(), good("A"), 0);
    s = applyLearn(s, good("B"), 0);
    s = finishLesson(s);
    expect(Object.keys(s.skills).sort()).toEqual(["A", "B"]);
    expect(s.lessons).toBe(1);
  });
  it("many right answers reach strong", () => {
    let s = emptyLearner();
    for (let i = 0; i < 8; i++) s = applyLearn(s, good("A"), 0);
    expect(levelOf(s.skills.A)).toBe("strong");
  });
  it("many wrong answers stay shaky", () => {
    let s = emptyLearner();
    for (let i = 0; i < 4; i++) s = applyLearn(s, bad("A"), 0);
    expect(levelOf(s.skills.A)).toBe("shaky");
  });
});

describe("levels, summary and next focus", () => {
  it.each([
    [{ p: 0.2, n: 0 }, "new"],
    [{ p: 0.3, n: 2 }, "shaky"],
    [{ p: 0.499, n: 1 }, "shaky"],
    [{ p: 0.5, n: 1 }, "getting_there"],
    [{ p: 0.84, n: 1 }, "getting_there"],
    [{ p: 0.85, n: 3 }, "strong"],
    [{ p: 0.99, n: 9 }, "strong"],
  ])("%j is %s", (entry, level) => {
    expect(levelOf(entry)).toBe(level);
  });
  it("summary lists the skills met, in a stable order, with a Say", () => {
    let s = applyLearn(emptyLearner(), good("JV.OPT.PARALLEL_RAY"), 0);
    s = applyLearn(s, bad("JV.OPT.IMAGE_WHERE"), 0);
    const rows = summary(s);
    expect(rows.map((r) => r.skill)).toEqual(["JV.OPT.IMAGE_WHERE", "JV.OPT.PARALLEL_RAY"]);
    expect(rows[0].say).toEqual({ key: "optics.skill.where" });
    expect(rows[0].level).toBe("shaky");
    expect(rows[1].level).toBe("getting_there");
  });
  it("an unknown skill still gets a line", () => {
    const rows = summary(applyLearn(emptyLearner(), good("X.UNKNOWN"), 0));
    expect(rows[0].say.key).toBe("session.skill_unknown");
  });
  it("summary of nothing is empty", () => {
    expect(summary(emptyLearner())).toEqual([]);
  });
  it("nextFocus picks the weakest skill that is not strong", () => {
    let s = emptyLearner();
    for (let i = 0; i < 8; i++) s = applyLearn(s, good("JV.OPT.FORMULA"), 0);
    s = applyLearn(s, good("JV.OPT.PARALLEL_RAY"), 0);
    s = applyLearn(s, bad("JV.OPT.IMAGE_WHERE"), 0);
    const focus = nextFocus(s);
    expect(focus?.skill).toBe("JV.OPT.IMAGE_WHERE");
    expect(focus?.level).toBe("shaky");
  });
  it("nextFocus is null when nothing is left to practise", () => {
    expect(nextFocus(emptyLearner())).toBeNull();
    let s = emptyLearner();
    for (let i = 0; i < 8; i++) s = applyLearn(s, good("A"), 0);
    expect(nextFocus(s)).toBeNull();
  });
});

describe("storage", () => {
  beforeEach(() => {
    resetLearner();
    window.localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    resetLearner();
  });

  it("an empty device gives an empty learner", () => {
    expect(loadLearner()).toEqual(emptyLearner());
  });
  it("round trips", () => {
    let s = applyLearn(emptyLearner(), bad("JV.OPT.IMAGE_WHERE", "JV.MIRROR.IMAGE_BEHIND"), 0);
    s = finishLesson(applyLearn(s, good("JV.OPT.PARALLEL_RAY"), 1));
    saveLearner(s);
    expect(loadLearner()).toEqual(s);
    expect(JSON.parse(window.localStorage.getItem(LEARNER_KEY) as string).v).toBe(1);
  });
  it("stores only scores and counts", () => {
    saveLearner(applyLearn(emptyLearner(), bad("S", "M"), 0));
    const raw = window.localStorage.getItem(LEARNER_KEY) as string;
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(["lessons", "mistakes", "skills", "v"]);
  });
  const corrupt = [
    "{not json",
    "null",
    "[]",
    "42",
    '"text"',
    "{}",
    '{"v":2,"skills":{},"mistakes":{},"lessons":0}',
    '{"v":1,"skills":{"A":{"p":"x","n":1}},"mistakes":{}}',
    '{"v":1,"skills":{"A":{"p":0.5,"n":1}},"mistakes":{"M":"many"}}',
    '{"v":1,"skills":null,"mistakes":{}}',
  ];
  it.each(corrupt)("corrupt storage %s gives an empty learner and does not throw", (raw) => {
    window.localStorage.setItem(LEARNER_KEY, raw);
    expect(() => loadLearner()).not.toThrow();
    expect(loadLearner()).toEqual(emptyLearner());
  });
  it("clamps out-of-range numbers it can still read", () => {
    window.localStorage.setItem(LEARNER_KEY, JSON.stringify({ v: 1, skills: { A: { p: 4, n: 2.7 } }, mistakes: { M: -3 }, lessons: 1.9 }));
    expect(loadLearner()).toEqual({ v: 1, skills: { A: { p: 1, n: 2 } }, mistakes: { M: 0 }, lessons: 1 });
  });
  it("reset forgets everything", () => {
    saveLearner(applyLearn(emptyLearner(), good("S"), 0));
    expect(resetLearner()).toEqual(emptyLearner());
    expect(window.localStorage.getItem(LEARNER_KEY)).toBeNull();
    expect(loadLearner()).toEqual(emptyLearner());
  });
  it("falls back to memory when storage throws on save", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    const s = applyLearn(emptyLearner(), good("S"), 0);
    expect(() => saveLearner(s)).not.toThrow();
    vi.restoreAllMocks();
    expect(loadLearner()).toEqual(s);
  });
  it("falls back to memory when storage throws on load", () => {
    const s = applyLearn(emptyLearner(), good("S"), 0);
    saveLearner(s);
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => loadLearner()).not.toThrow();
    expect(loadLearner()).toEqual(s);
  });
  it("reset does not throw when storage throws", () => {
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(() => resetLearner()).not.toThrow();
  });
  it("the state shape matches LearnerState", () => {
    const s: LearnerState = emptyLearner();
    expect(s.v).toBe(1);
  });
});

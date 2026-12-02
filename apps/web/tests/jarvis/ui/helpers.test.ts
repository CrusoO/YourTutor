import { JARVIS_CSS } from "@/lib/jarvis/ui/css";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseAttempt, readReply } from "@/lib/jarvis/ui/attempt";
import { buildDragMap, keyValue, snap, valueAtX } from "@/lib/jarvis/ui/drag";
import { LessonRunner } from "@/lib/jarvis/ui/runner";
import { FALLBACK_RULES, loadScreen, screenFromRules } from "@/lib/jarvis/ui/screen";
import { readFlag, writeFlag } from "@/lib/jarvis/ui/prefs";
import { figureSpec, fakeDeps, lesson, renderFigure, startSession, step } from "./fixtures";

vi.mock("@/lib/jarvis/copy", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/lib/jarvis/copy")>();
  const { TEST_COPY } = await import("./fixtures");
  return { ...o, copy: (say: import("@/lib/jarvis/types").Say) => o.copy(say, { ...o.copyTables(), ...TEST_COPY }) };
});

const cm = { unit: "m", displayUnit: "cm", scale: 0.01 };

describe("parseAttempt", () => {
  it("scales a bare number and the displayed unit", () => {
    expect(parseAttempt("12", cm)).toBe(0.12);
    expect(parseAttempt("12 cm", cm)).toBe(0.12);
    expect(parseAttempt(" 12CM. ", cm)).toBe(0.12);
    expect(parseAttempt("7,5", cm)).toBe(0.075);
    expect(parseAttempt("-3", cm)).toBe(-0.03);
    expect(parseAttempt("−3", cm)).toBe(-0.03);
  });
  it("takes the SI unit as it is", () => {
    expect(parseAttempt("0.12 m", cm)).toBe(0.12);
  });
  it("reads number words, filler and units of the same kind", () => {
    expect(parseAttempt("twelve", cm)).toBe(0.12);
    expect(parseAttempt("it is about twenty five", cm)).toBe(0.25);
    expect(parseAttempt("two point five cm", cm)).toBe(0.025);
    expect(parseAttempt("the answer is 3 cm.", cm)).toBe(0.03);
    expect(parseAttempt("30 mm", cm)).toBeCloseTo(0.03);
    expect(parseAttempt("1200 mA", { unit: "A", displayUnit: "A", scale: 1 })).toBeCloseTo(1.2);
    expect(parseAttempt("half", { unit: "A", displayUnit: "A", scale: 1 })).toBe(0.5);
  });
  it("tells an answer from 'I don't know', a hint request, a question and a wrong unit", () => {
    expect(readReply("I don't know", cm)).toEqual({ k: "stuck" });
    expect(readReply("no idea", cm)).toEqual({ k: "stuck" });
    expect(readReply("can I get a hint", cm)).toEqual({ k: "hint" });
    expect(readReply("why does a mirror flip things", cm)).toEqual({ k: "words" });
    expect(readReply("12 kg", cm)).toEqual({ k: "wrongUnit" });
  });
  it("is unreadable for other units and two numbers", () => {
    expect(parseAttempt("12 kg", cm)).toBeNull();
    expect(parseAttempt("12 and 13", cm)).toBeNull();
    expect(parseAttempt("", cm)).toBeNull();
  });
  it("avoids float noise", () => {
    expect(parseAttempt("3", { unit: "x", displayUnit: "y", scale: 0.1 })).toBe(0.3);
  });
});

describe("drag helpers", () => {
  const d = figureSpec.drag!;
  it("snaps to the step and clamps", () => {
    expect(snap(0.23, d)).toBe(0.25);
    expect(snap(9, d)).toBe(0.5);
    expect(snap(-1, d)).toBe(0.1);
  });
  it("asks the figure where the ends are and maps x back to a value", () => {
    const map = buildDragMap(figureSpec, { params: { u: 0.2 }, cues: [] }, renderFigure)!;
    expect(map.x0).toBeCloseTo(20 + 0.1 * 600);
    expect(valueAtX(map, 20 + 0.3 * 600, d)).toBe(0.3);
    expect(valueAtX(map, 9999, d)).toBe(0.5);
  });
  it("returns no map when the figure throws or has no handle", () => {
    expect(buildDragMap(figureSpec, { params: {}, cues: [] }, () => { throw new Error("x"); })).toBeNull();
    expect(buildDragMap({ ...figureSpec, drag: undefined }, { params: {}, cues: [] }, renderFigure)).toBeNull();
  });
  it("maps keys", () => {
    expect(keyValue(0.2, "ArrowRight", d)).toBe(0.25);
    expect(keyValue(0.2, "ArrowLeft", d)).toBe(0.15);
    expect(keyValue(0.2, "Home", d)).toBe(0.1);
    expect(keyValue(0.2, "End", d)).toBe(0.5);
    expect(keyValue(0.2, "PageUp", d)).toBe(0.5);
    expect(keyValue(0.2, "a", d)).toBeNull();
  });
});

describe("LessonRunner", () => {
  afterEach(() => vi.useRealTimers());
  function make() {
    const spoken: string[] = [];
    const learned: unknown[] = [];
    const changes: string[] = [];
    const deps = fakeDeps();
    const runner = new LessonRunner({
      lesson: lesson(),
      start: startSession,
      step,
      diagnose: deps.diagnose,
      onChange: (s) => changes.push(s.phase),
      io: { speak: (t) => spoken.push(t), learn: (e) => learned.push(e) },
    });
    return { runner, spoken, learned, changes };
  }
  it("speaks start effects with resolved copy, not raw keys", () => {
    const { spoken } = make();
    expect(spoken).toEqual(["Where will it form?"]);
  });
  it("runs learn effects and waits, then dispatches the follow-up event", () => {
    vi.useFakeTimers();
    const { runner, learned, changes } = make();
    runner.dispatch({ t: "choose", id: "a" });
    expect(learned).toHaveLength(1);
    expect(runner.session.phase).toBe("reveal");
    vi.advanceTimersByTime(450);
    expect(runner.session.phase).toBe("explore");
    expect(changes).toEqual(["reveal", "explore"]);
  });
  it("cancels a pending wait when the learner acts, and after dispose", () => {
    vi.useFakeTimers();
    const { runner } = make();
    runner.dispatch({ t: "choose", id: "a" });
    runner.dispatch({ t: "stuck" });
    vi.advanceTimersByTime(300);
    expect(runner.session.phase).toBe("reveal");
    runner.dispatch({ t: "beat_done" });
    runner.dispose();
    runner.dispatch({ t: "next" });
    expect(runner.session.phase).toBe("explore");
  });
});

describe("safety screen", () => {
  it("flags distress phrases from the published rules", () => {
    const screen = screenFromRules({ ...FALLBACK_RULES, distress_terms: ["feel hopeless"] });
    expect(screen("I feel hopeless today")).toBe("distress");
    expect(screen("a candle 20 cm away")).toBe("ok");
    expect(screen("   ")).toBe("empty");
  });
  it("falls back to cautious built-in rules when the table cannot be fetched", async () => {
    const screen = await loadScreen(() => Promise.reject(new Error("offline")));
    expect(screen("i want to die")).toBe("distress");
    expect(screen("2x + 3 = 11")).toBe("ok");
  });
  it("only asks the server for the rule table, never the typed text", async () => {
    const fetchRules = vi.fn().mockResolvedValue(FALLBACK_RULES);
    const screen = await loadScreen(fetchRules);
    screen("secret words");
    expect(fetchRules).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(fetchRules.mock.calls)).not.toContain("secret");
  });
});

describe("prefs", () => {
  it("remembers a flag and survives blocked storage", () => {
    writeFlag("k", false);
    expect(readFlag("k", true)).toBe(false);
    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readFlag("k", true)).toBe(true);
    spy.mockRestore();
  });
});

describe("responsive styles", () => {
  it("has small-phone, tablet and desktop breakpoints and a two-column desktop card", () => {
    expect(JARVIS_CSS).toMatch(/@media \(max-width:380px\)/);
    expect(JARVIS_CSS).toMatch(/@media \(min-width:640px\)/);
    expect(JARVIS_CSS).toMatch(/@media \(min-width:960px\)/);
    expect(JARVIS_CSS).toMatch(/jv-layout\.jv-has-vis\{grid-template-columns/);
  });
});

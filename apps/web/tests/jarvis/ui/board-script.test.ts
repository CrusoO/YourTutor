import { describe, expect, it } from "vitest";
import { boardProgress, boardScript } from "@/lib/jarvis/ui/board-script";
import { copy } from "@/lib/jarvis/copy";
import { FAMILIES } from "@/lib/jarvis/families";
import type { Solution } from "@/lib/jarvis/types";

/** The board shows the verified solution, a line at a time, and never gives the answer away early. */
describe("the board script", () => {
  it("is exactly the lesson's own solution steps and answers", () => {
    const text = "a candle 30 cm in front of a concave mirror with focal length 10 cm";
    const lesson = (() => {
      for (const fam of FAMILIES) {
        const p = fam.match(text);
        if (!p) continue;
        try {
          return fam.lesson(p);
        } catch {
          /* this family cannot build it: try the next */
        }
      }
      return null;
    })();
    expect(lesson, "a mirror problem should build a lesson").not.toBeNull();
    const script = boardScript(lesson!.solution, copy);
    expect(script.lines.length).toBe(lesson!.solution.steps.length);
    expect(script.lines.length).toBeGreaterThan(1);
    script.lines.forEach((l, i) => expect(l.text).toBe(copy(lesson!.solution.steps[i]!.say)));
    expect(script.answers).toEqual(lesson!.solution.answers.map((a) => a.shown));
  });

  it("writes a line for each beat of the explanation, and nothing before it", () => {
    expect(boardProgress("predict", 0, 4, false)).toEqual({ lines: 0, answer: false });
    expect(boardProgress("test", 0, 4, false)).toEqual({ lines: 0, answer: false });
    expect(boardProgress("attempt", 0, 4, false)).toEqual({ lines: 0, answer: false });
    expect(boardProgress("reveal", 0, 4, false)).toEqual({ lines: 1, answer: false });
    expect(boardProgress("reveal", 2, 4, false)).toEqual({ lines: 3, answer: false });
    expect(boardProgress("reveal", 9, 4, false).lines).toBe(4); // never more lines than there are
  });

  it("shows the answer only when the lesson wraps up, or the learner has won", () => {
    for (const p of ["predict", "test", "attempt", "reveal", "explore"] as const) expect(boardProgress(p, 1, 3, false).answer, p).toBe(false);
    expect(boardProgress("recap", 0, 3, false)).toEqual({ lines: 3, answer: true });
    expect(boardProgress("done", 0, 3, false)).toEqual({ lines: 3, answer: true });
    expect(boardProgress("explore", 0, 3, true).answer).toBe(true);
  });

  it("builds a script from a plain solution with no maths", () => {
    const solution = { answers: [{ shown: "v = 5 m/s" }], steps: [{ say: { key: "ui.hello" } }], checks: [], verified: true } as unknown as Solution;
    const s = boardScript(solution, () => "step");
    expect(s).toEqual({ lines: [{ text: "step" }], answers: ["v = 5 m/s"] });
  });
});

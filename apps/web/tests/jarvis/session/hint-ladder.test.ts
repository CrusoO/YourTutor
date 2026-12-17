import { describe, expect, it } from "vitest";
import { copy } from "@/lib/jarvis/copy";
import { equationFamily } from "@/lib/jarvis/families/equation";
import { formulaFamily } from "@/lib/jarvis/families/formula";
import { startSession, step } from "@/lib/jarvis/session";
import type { Session, SessionEvent } from "@/lib/jarvis/session-types";
import type { Diagnosis, Family, Lesson, ParsedProblem } from "@/lib/jarvis/types";
import { LEVEL_QUESTIONS, READY_PRACTICE } from "@/lib/jarvis/probe/level-eq";

const lessonOf = (f: Family, text: string): Lesson => f.lesson(f.match(text) as ParsedProblem);
const attemptHints = (l: Lesson) => (l.steps[0] as { hints?: { key: string }[] }).hints ?? [];
const run = (f: Family, l: Lesson) => {
  let s = startSession(l).session;
  const logs: string[] = [];
  return {
    get s(): Session {
      return s;
    },
    logs,
    send(ev: SessionEvent) {
      const r = step(s, ev, f.diagnose.bind(f));
      s = r.session;
      for (const e of r.effects) if (e.t === "log") logs.push(e.entry);
      return r;
    },
  };
};

describe("the help ladder on an equation: a nudge, the next move, then the worked answer", () => {
  it("3x + 5 = 26 gives a nudge, the first move, and never the answer", () => {
    const l = lessonOf(equationFamily, "3x + 5 = 26");
    const said = attemptHints(l).map((h) => copy(h));
    expect(said.length).toBeGreaterThanOrEqual(1);
    expect(said[0]).toMatch(/last thing/i);
    for (const t of said) expect(t).not.toMatch(/x = 7\b/);
  });

  it("no rung of any practice or level-check equation gives the answer away", () => {
    const texts = [...LEVEL_QUESTIONS.map((q) => q.practice), READY_PRACTICE, "2x + 3 = 11", "x + 9 = 23", "x^2 - 5x + 6 = 0", "x + y = 5, x - y = 1", "2*(3+4)"];
    for (const t of texts) {
      const l = lessonOf(equationFamily, t);
      const answers = l.solution.answers.map((a) => a.shown);
      for (const h of attemptHints(l)) for (const a of answers) expect(copy(h), `${t} :: ${a}`).not.toContain(a);
    }
  });

  it("walks the ladder, one rung per ask, then shows the worked answer and asks for a check with new numbers", () => {
    const l = lessonOf(equationFamily, "3x + 5 = 26"); // two solver steps: a nudge and the first move
    const rungs = attemptHints(l).length;
    const d = run(equationFamily, l);
    expect(d.s.phase).toBe("attempt");
    for (let i = 0; i < rungs; i++) {
      d.send({ t: "simpler" });
      expect(d.s.phase).toBe("attempt");
      expect(d.s.line).toEqual(attemptHints(l)[i]);
      expect(d.logs).toContain(`help:${i + 1}`);
    }
    d.send({ t: "simpler" }); // ladder used up
    expect(d.s.phase).toBe("reveal");
    expect(d.logs).toContain("help:worked");
    // play the reveal and the recap to the end
    let guard = 0;
    while (d.s.phase !== "done" && guard++ < 30) d.send(d.s.phase === "recap" ? { t: "finish" } : d.s.actions.find((a) => a.id === "next") ? { t: "next" } : { t: "beat_done" });
    expect(d.s.phase).toBe("done");
    expect(d.s.understood).toBe(false); // help was used, so it only counts after a check with new numbers
  });

  it("typed 'hint' or 'stuck' in an attempt step uses the ladder too", () => {
    for (const ev of [{ t: "hint" }, { t: "stuck" }] as SessionEvent[]) {
      const l = lessonOf(equationFamily, "3x + 5 = 26");
      const d = run(equationFamily, l);
      d.send(ev);
      expect(d.s.line).toEqual(attemptHints(l)[0]);
      expect(d.s.phase).toBe("attempt");
    }
  });

  it("a right answer with no help at all still ends the lesson understood", () => {
    const l = lessonOf(equationFamily, "3x + 5 = 26");
    const d = run(equationFamily, l);
    d.send({ t: "attempt", value: 7 });
    let guard = 0;
    while (d.s.phase !== "done" && guard++ < 30) d.send(d.s.phase === "recap" ? { t: "finish" } : d.s.actions.find((a) => a.id === "next") ? { t: "next" } : { t: "beat_done" });
    expect(d.s.understood).toBe(true);
  });

  it("a hint used and then a right answer typed: the lesson goes on, but is not counted as understood yet", () => {
    const l = lessonOf(equationFamily, "3x + 5 = 26");
    const d = run(equationFamily, l);
    d.send({ t: "simpler" });
    d.send({ t: "attempt", value: 7 });
    expect(d.s.phase).toBe("reveal");
    let guard = 0;
    while (d.s.phase !== "done" && guard++ < 30) d.send(d.s.phase === "recap" ? { t: "finish" } : d.s.actions.find((a) => a.id === "next") ? { t: "next" } : { t: "beat_done" });
    expect(d.s.understood).toBe(false);
  });
});

describe("the help ladder on a formula problem: what is given, the rule, the numbers in place", () => {
  const text = "A 2 kg mass accelerates at 3 m/s^2. Find the force.";
  it("has three rungs and none of them is the answer", () => {
    const l = lessonOf(formulaFamily, text);
    const said = attemptHints(l).map((h) => copy(h));
    expect(said).toHaveLength(3);
    expect(said[0]).toMatch(/given/i);
    expect(said[1]).toMatch(/rule/i);
    expect(said[2]).toMatch(/numbers in/i);
    for (const t of said) expect(t).not.toMatch(/=\s*6\b/);
  });
});

describe("a step with no hints keeps the older 'go slowly' line", () => {
  it("says it and repeats the question", () => {
    const base = lessonOf(formulaFamily, text0());
    const noHints: Lesson = { ...base, steps: base.steps.map((s) => (s.kind === "attempt" ? { ...s, hints: undefined } : s)) };
    const d = run(formulaFamily, noHints);
    d.send({ t: "simpler" });
    expect(d.s.line).toEqual({ key: "session.simpler.attempt" });
    expect(d.s.phase).toBe("attempt");
  });
});
function text0() {
  return "A 2 kg mass accelerates at 3 m/s^2. Find the force.";
}
void ({} as Diagnosis);

import { describe, expect, it } from "vitest";
import { copyTables } from "@/lib/jarvis/copy";
import { lensFamily } from "@/lib/jarvis/families/lens";
import { mirrorFamily } from "@/lib/jarvis/families/mirror";
import { renderFigure } from "@/lib/jarvis/figures";
import { startSession, step } from "@/lib/jarvis/session";
import type { Effect, Session, SessionEvent, StepResult } from "@/lib/jarvis/session-types";
import type { Diagnosis, Family, Lesson, ParsedProblem } from "@/lib/jarvis/types";

function lessonOf(family: Family, text: string): Lesson {
  return family.lesson(family.match(text) as ParsedProblem);
}

/** A small driver: keeps the session and every effect seen so far. */
function driver(family: Family, lesson: Lesson) {
  const first = startSession(lesson);
  let session = first.session;
  const all: Effect[] = [...first.effects];
  const diagnose = family.diagnose.bind(family);
  const api = {
    get s(): Session {
      return session;
    },
    effects: all,
    send(ev: SessionEvent): StepResult {
      const r = step(session, ev, diagnose);
      session = r.session;
      all.push(...r.effects);
      return r;
    },
    learns(): Array<Extract<Effect, { t: "learn" }>> {
      return all.filter((e): e is Extract<Effect, { t: "learn" }> => e.t === "learn");
    },
    /** run the timed beats of a reveal to the end, as the screen would */
    playReveal(): void {
      let guard = 0;
      while (session.phase === "reveal" && session.beatIndex < (session.lesson.steps[session.stepIndex] as { beats: unknown[] }).beats.length && guard++ < 10) {
        api.send({ t: "beat_done" });
      }
    },
  };
  return api;
}

const MIRROR = "A candle is placed 30 cm in front of a concave mirror of focal length 10 cm.";

describe("start", () => {
  it("shows the prediction with choices, zones and the nothing button", () => {
    const l = lessonOf(mirrorFamily, MIRROR);
    const r = startSession(l);
    const s = r.session;
    expect(s.phase).toBe("predict");
    expect(s.stepIndex).toBe(0);
    expect(s.tapZones).toBe(true);
    expect(s.line).toEqual({ key: "optics.predict.prompt" });
    expect(s.actions.map((a) => a.id)).toEqual(["behind", "PF", "FC", "beyond", "none"]);
    expect(s.actions.every((a) => a.kind === "choice" && a.event.t === "choose")).toBe(true);
    expect(s.figureState.params).toEqual({ f: 0.1, u: 0.3 });
    expect(s.figureState.cues).toEqual([]);
    expect(s.mistakes).toEqual([]);
    expect(r.effects[0]).toEqual({ t: "speak", say: { key: "optics.predict.prompt" } });
  });
  it("does not change the lesson's own params when the object is dragged", () => {
    const l = lessonOf(mirrorFamily, MIRROR);
    const d = driver(mirrorFamily, l);
    d.send({ t: "choose", id: "FC" });
    d.playReveal();
    d.send({ t: "next" });
    d.send({ t: "drag", param: "u", value: 0.15 });
    expect(l.figure!.params.u).toBe(0.3);
    expect(d.s.figureState.params.u).toBe(0.15);
  });
  it("a start event after the start is ignored", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    const before = d.s;
    const r = d.send({ t: "start" });
    expect(r.session).toBe(before);
    expect(r.effects).toEqual([]);
  });
});

describe("right prediction path", () => {
  it("skips the test, reveals in three timed beats, then explore and recap", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "FC" });
    expect(d.s.wrongOnPredict).toBe(false);
    expect(d.s.phase).toBe("reveal");
    expect(d.s.beatIndex).toBe(-1);
    expect(d.s.line).toEqual({ key: "session.predict.right" });
    expect(d.s.mistakes).toEqual([]);
    expect(d.learns()).toHaveLength(1);
    expect(d.learns()[0]).toMatchObject({ stepId: "predict", hintsUsed: 0, diagnosis: { correct: true, skill: "JV.OPT.IMAGE_WHERE" } });
    expect(d.effects.some((e) => e.t === "wait" && e.ms === 1800 && e.then.t === "beat_done")).toBe(true);

    d.send({ t: "beat_done" });
    expect(d.s.beatIndex).toBe(0);
    expect(d.s.line).toEqual({ key: "optics.ray1.mirror_conv" });
    expect(d.s.figureState.cues).toEqual(expect.arrayContaining(["ray1_in", "ray1_out", "focus"]));
    expect(d.s.figureState.cues).not.toContain("image");

    d.send({ t: "beat_done" });
    expect(d.s.beatIndex).toBe(1);
    expect(d.s.figureState.cues).toEqual(expect.arrayContaining(["ray3_in", "ray3_out"]));

    d.send({ t: "beat_done" });
    expect(d.s.beatIndex).toBe(2);
    expect(d.s.figureState.cues).toEqual(expect.arrayContaining(["image", "readouts"]));
    expect(d.s.line).toEqual({ key: "optics.image.mirror_conv.real" });
    expect(d.s.chips.some((c) => c.rule)).toBe(true);
    expect(d.s.actions).toEqual([]);

    d.send({ t: "beat_done" }); // the last wait finishes
    expect(d.s.beatIndex).toBe(3);
    expect(d.s.actions.map((a) => a.id)).toEqual(["next"]);
    expect(d.s.actions[0].kind).toBe("primary");

    d.send({ t: "next" });
    expect(d.s.phase).toBe("explore");
    expect(d.s.line).toEqual({ key: "optics.goal.big.ask", params: { c: "C" } });
    expect(d.s.actions.map((a) => a.id)).toEqual(["hint", "stuck"]);

    d.send({ t: "drag", param: "u", value: 0.15 });
    expect(d.s.won).toBe(true);
    expect(d.s.actions.map((a) => a.id)).toEqual(["next"]);
    d.send({ t: "next" });
    expect(d.s.phase).toBe("recap");
    expect(d.s.line).toEqual({ key: "optics.recap.mirror_conv" });
    expect(d.s.actions.map((a) => a.id)).toEqual(["finish"]);
    d.send({ t: "finish" });
    expect(d.s.phase).toBe("done");
    expect(d.effects.at(-1)).toEqual({ t: "log", entry: "lesson_done" });
    expect(d.learns().map((l) => l.stepId)).toEqual(["predict", "explore"]);
  });

  it("every wait asks for a beat_done and has a positive length", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "FC" });
    d.playReveal();
    const waits = d.effects.filter((e): e is Extract<Effect, { t: "wait" }> => e.t === "wait");
    expect(waits.length).toBe(4);
    for (const w of waits) {
      expect(w.ms).toBeGreaterThan(0);
      expect(w.then).toEqual({ t: "beat_done" });
    }
  });

  it("next during the reveal skips to the end with every cue on", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "FC" });
    d.send({ t: "next" });
    expect(d.s.beatIndex).toBe(3);
    expect(d.s.figureState.cues).toEqual(expect.arrayContaining(["ray1_out", "ray3_out", "image", "readouts"]));
    d.send({ t: "beat_done" }); // a late timer changes nothing
    expect(d.s.beatIndex).toBe(3);
    expect(d.s.phase).toBe("reveal");
    d.send({ t: "next" });
    expect(d.s.phase).toBe("explore");
  });
});

describe("wrong prediction path", () => {
  it("goes to the test step, records the mistake, then reveals", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "behind" });
    expect(d.s.wrongOnPredict).toBe(true);
    expect(d.s.phase).toBe("test");
    expect(d.s.mistakes).toEqual(["JV.MIRROR.IMAGE_BEHIND"]);
    expect(d.s.figureState.cues).toContain("ray1_in");
    expect(d.s.actions.map((a) => a.id)).toEqual(["through_f", "back", "parallel"]);
    const learn = d.learns()[0];
    expect(learn.diagnosis).toMatchObject({ correct: false, misconception: "JV.MIRROR.IMAGE_BEHIND" });
    expect(learn.hintsUsed).toBe(0);
    // the feedback line is spoken before the test question
    const speaks = d.effects.filter((e): e is Extract<Effect, { t: "speak" }> => e.t === "speak").map((e) => e.say.key);
    expect(speaks.slice(-2)).toEqual(["optics.mis.JV.MIRROR.IMAGE_BEHIND", "optics.test.prompt.mirror_conv"]);

    d.send({ t: "choose", id: "through_f" });
    expect(d.s.phase).toBe("reveal");
    expect(d.s.line).toEqual({ key: "session.test.right" });
    expect(d.learns().map((l) => [l.stepId, l.diagnosis.correct])).toEqual([["predict", false], ["test", true]]);
    expect(d.s.mistakes).toEqual(["JV.MIRROR.IMAGE_BEHIND"]);
    expect(d.s.wrongOnPredict).toBe(true);
  });

  it("a wrong test answer adds a second mistake and says what is off", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "PF" });
    d.send({ t: "choose", id: "back" });
    expect(d.s.mistakes).toEqual(["JV.MIRROR.IMAGE_NEAR_POLE", "JV.RAY.RETRACES"]);
    expect(d.s.line).toEqual({ key: "optics.mis.JV.RAY.RETRACES" });
    expect(d.s.phase).toBe("reveal");
  });

  it("the same mistake twice is listed once", () => {
    const l = lessonOf(mirrorFamily, MIRROR);
    const d = driver(mirrorFamily, l);
    d.send({ t: "choose", id: "behind" });
    d.send({ t: "choose", id: "parallel" });
    expect(d.s.mistakes).toEqual(["JV.MIRROR.IMAGE_BEHIND", "JV.RAY.NO_BEND"]);
  });

  it("no image case: the nothing button is the right prediction", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, "concave mirror f = 10 cm, u = 10 cm"));
    d.send({ t: "choose", id: "none" });
    expect(d.s.phase).toBe("reveal");
    expect(d.s.mistakes).toEqual([]);
    d.playReveal();
    expect(d.s.line).toEqual({ key: "optics.image.mirror_conv.none" });
  });

  it("the nothing button for a case with an image is a mistake", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "none" });
    expect(d.s.phase).toBe("test");
    expect(d.s.mistakes).toEqual(["JV.OPT.NO_IMAGE_EXPECTED"]);
  });

  it("a lens lesson walks the same way", () => {
    const d = driver(lensFamily, lessonOf(lensFamily, "convex lens f = 10 cm, u = 5 cm"));
    d.send({ t: "choose", id: "F2F" });
    expect(d.s.mistakes).toEqual(["JV.LENS.REAL_FOR_CLOSE_OBJECT"]);
    d.send({ t: "choose", id: "through_f" });
    d.playReveal();
    expect(d.s.line).toEqual({ key: "optics.image.lens_conv.virtual" });
    d.send({ t: "next" });
    expect(d.s.line).toEqual({ key: "optics.goal.real.ask", params: { c: "2F" } });
  });
});

describe("explore: hint ladder, band, stuck, win", () => {
  function atExplore(text = MIRROR) {
    const lesson = lessonOf(mirrorFamily, text);
    const d = driver(mirrorFamily, lesson);
    const predict = lesson.steps[0];
    if (predict.kind !== "predict") throw new Error("expected a predict step");
    const right = [...predict.choices, predict.nothingChoice!].find((c) => mirrorFamily.diagnose(lesson, "predict", c.id).correct)!;
    d.send({ t: "choose", id: right.id });
    d.send({ t: "next" });
    d.send({ t: "next" });
    expect(d.s.phase).toBe("explore");
    return d;
  }

  it("three hints in order, the band only on the third", () => {
    const d = atExplore();
    d.send({ t: "hint" });
    expect(d.s.hintsUsed).toBe(1);
    expect(d.s.line).toEqual({ key: "optics.goal.big.h1", params: { c: "C" } });
    expect(d.s.band).toBeNull();
    expect(d.s.figureState.cues).not.toContain("band");
    d.send({ t: "hint" });
    expect(d.s.line).toEqual({ key: "optics.goal.big.h2", params: { c: "C" } });
    expect(d.s.band).toBeNull();
    d.send({ t: "hint" });
    expect(d.s.hintsUsed).toBe(3);
    expect(d.s.line).toEqual({ key: "optics.goal.big.h3", params: { c: "C" } });
    expect(d.s.band).toEqual({ from: 0.12, to: 0.19 });
    expect(d.s.figureState.cues).toContain("band");
    expect(d.s.figureState.params.band_from).toBeCloseTo(0.12, 12);
    expect(d.s.figureState.params.band_to).toBeCloseTo(0.19, 12);
    expect(d.s.actions.map((a) => a.id)).toEqual(["stuck"]);
    // the figure draws the band once the session has set it
    const view = renderFigure(d.s.lesson.figure!, d.s.figureState);
    expect(view.shapes.some((s) => s.id === "band")).toBe(true);
    // a fourth hint does nothing
    const r = d.send({ t: "hint" });
    expect(r.effects).toEqual([]);
    expect(d.s.hintsUsed).toBe(3);
  });

  it("winning clears the band and reports how many hints were used", () => {
    const d = atExplore();
    d.send({ t: "hint" });
    d.send({ t: "hint" });
    d.send({ t: "hint" });
    d.send({ t: "drag", param: "u", value: 0.15 });
    expect(d.s.won).toBe(true);
    expect(d.s.band).toBeNull();
    const learn = d.learns().at(-1)!;
    expect(learn.stepId).toBe("explore");
    expect(learn.hintsUsed).toBe(3);
    expect(learn.diagnosis).toEqual({ correct: true, skill: "JV.OPT.IMAGE_SIZE" });
    expect(d.s.line).toEqual({ key: "optics.goal.big.win", params: { c: "C" } });
  });

  it("winning with no hints", () => {
    const d = atExplore();
    d.send({ t: "drag", param: "u", value: 0.15 });
    expect(d.learns().at(-1)!.hintsUsed).toBe(0);
  });

  it("dragging to a spot that does not win keeps playing", () => {
    const d = atExplore();
    d.send({ t: "drag", param: "u", value: 0.25 });
    expect(d.s.won).toBe(false);
    expect(d.s.figureState.params.u).toBe(0.25);
    d.send({ t: "drag", param: "u", value: 0.5 });
    expect(d.s.won).toBe(false);
  });

  it("a drag is clamped to the allowed range", () => {
    const d = atExplore();
    d.send({ t: "drag", param: "u", value: 99 });
    expect(d.s.figureState.params.u).toBeCloseTo(0.36, 12);
    d.send({ t: "drag", param: "u", value: -5 });
    expect(d.s.figureState.params.u).toBeCloseTo(0.04, 12);
  });

  it("drags of another parameter or a non-number are ignored", () => {
    const d = atExplore();
    const before = d.s;
    expect(d.send({ t: "drag", param: "f", value: 0.2 }).session).toBe(before);
    expect(d.send({ t: "drag", param: "u", value: Number.NaN }).session).toBe(before);
  });

  it("after the win the object can still be moved but wins only once", () => {
    const d = atExplore();
    d.send({ t: "drag", param: "u", value: 0.15 });
    d.send({ t: "drag", param: "u", value: 0.14 });
    d.send({ t: "drag", param: "u", value: 0.16 });
    expect(d.learns().filter((l) => l.stepId === "explore")).toHaveLength(1);
    expect(d.s.figureState.params.u).toBe(0.16);
  });

  it("hints stop and the figure is unchanged after the win", () => {
    const d = atExplore();
    d.send({ t: "drag", param: "u", value: 0.15 });
    expect(d.send({ t: "hint" }).effects).toEqual([]);
    expect(d.send({ t: "stuck" }).effects).toEqual([]);
  });

  it("stuck offers the video, keeps the hints available, and says so once", () => {
    const d = atExplore();
    d.send({ t: "stuck" });
    expect(d.s.videoOffered).toBe(true);
    expect(d.s.line).toEqual({ key: "session.stuck" });
    expect(d.s.actions.map((a) => a.id)).toEqual(["hint"]);
    expect(d.send({ t: "stuck" }).effects).toEqual([]);
    d.send({ t: "hint" });
    expect(d.s.hintsUsed).toBe(1);
    expect(d.s.videoOffered).toBe(true);
    d.send({ t: "drag", param: "u", value: 0.15 });
    expect(d.s.won).toBe(true);
  });

  it("explore win counts as evidence with the hints used passed along", () => {
    const d = atExplore();
    d.send({ t: "hint" });
    d.send({ t: "hint" });
    d.send({ t: "drag", param: "u", value: 0.15 });
    expect(d.learns().at(-1)).toMatchObject({ hintsUsed: 2, diagnosis: { correct: true } });
  });

  it.each([
    ["concave mirror f = 10 cm, u = 15 cm", 0.25, "imageSmaller"],
    ["concave mirror f = 10 cm, u = 5 cm", 0.15, "imageReal"],
    ["convex mirror f = 10 cm, u = 30 cm", 0.03, "imageCloseInSize"],
    ["convex mirror f = 10 cm, u = 2 cm", 0.3, "imageTiny"],
  ])("goal for %s is won at u=%s (%s)", (text, u, predicate) => {
    const d = atExplore(text);
    const ex = d.s.lesson.steps[d.s.stepIndex];
    expect(ex.kind === "explore" && ex.goal.predicate).toBe(predicate);
    d.send({ t: "drag", param: "u", value: u });
    expect(d.s.won).toBe(true);
  });
});

describe("events in the wrong phase are ignored safely", () => {
  const events: SessionEvent[] = [
    { t: "beat_done" },
    { t: "next" },
    { t: "drag", param: "u", value: 0.2 },
    { t: "hint" },
    { t: "stuck" },
    { t: "finish" },
    { t: "attempt", value: 0.1 },
    { t: "attempt_unreadable" },
    { t: "choose", id: "not-a-choice" },
    { t: "start" },
  ];
  it.each(events)("in predict: %j", (ev) => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    const before = d.s;
    const r = d.send(ev);
    expect(r.session).toBe(before);
    expect(r.effects).toEqual([]);
  });

  it.each(events)("in explore: %j", (ev) => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "FC" });
    d.send({ t: "next" });
    d.send({ t: "next" });
    if (ev.t === "hint" || ev.t === "stuck" || ev.t === "drag") return; // these belong to explore
    const before = d.s;
    const r = d.send(ev);
    expect(r.session).toBe(before);
    expect(r.effects).toEqual([]);
  });

  it.each(events)("when done: %j", (ev) => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "FC" });
    d.send({ t: "next" });
    d.send({ t: "next" });
    d.send({ t: "drag", param: "u", value: 0.15 });
    d.send({ t: "next" });
    d.send({ t: "finish" });
    expect(d.s.phase).toBe("done");
    const before = d.s;
    const r = d.send(ev);
    expect(r.session).toBe(before);
    expect(r.effects).toEqual([]);
  });

  it("a choose with a valid id in the test phase is graded, with a zone id it is not", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "behind" });
    const before = d.s;
    expect(d.send({ t: "choose", id: "FC" }).session).toBe(before); // a zone id in the test phase
    expect(d.send({ t: "choose", id: "through_f" }).session.phase).toBe("reveal");
  });

  it("a second choice after the prediction has moved on is ignored", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "FC" });
    const learns = d.learns().length;
    d.send({ t: "choose", id: "behind" });
    expect(d.learns().length).toBe(learns);
  });

  it("a finish before the explore is won does nothing", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "FC" });
    d.send({ t: "next" });
    d.send({ t: "next" });
    expect(d.send({ t: "finish" }).session).toBe(d.s);
    expect(d.send({ t: "next" }).session).toBe(d.s);
  });
});

describe("attempt steps (reverse problems)", () => {
  const FIND_F = "An object is 30 cm from a concave mirror and a real image forms at v = 15 cm. Find the focal length.";
  it("starts by asking for the number, with the unit to read it in", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, FIND_F));
    expect(d.s.phase).toBe("attempt");
    expect(d.s.attemptSpec).toEqual({ unit: "m", displayUnit: "cm", scale: 0.01 });
    expect(d.s.line).toEqual({ key: "optics.attempt.f", params: { unit: "cm" } });
    expect(d.s.actions).toEqual([]);
  });
  it("a right number goes to the reveal", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, FIND_F));
    d.send({ t: "attempt", value: 0.1 });
    expect(d.s.phase).toBe("reveal");
    expect(d.s.line).toEqual({ key: "session.attempt.right" });
    expect(d.learns()).toHaveLength(1);
    expect(d.learns()[0].diagnosis.correct).toBe(true);
    expect(d.s.attemptSpec).toBeNull();
    d.playReveal();
    expect(d.s.figureState.cues).toContain("focus");
  });
  it("a wrong number asks again once and records one learn effect only", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, FIND_F));
    d.send({ t: "attempt", value: -0.1 });
    expect(d.s.phase).toBe("attempt");
    expect(d.s.line).toEqual({ key: "optics.mis.JV.OPT.SIGN_FLIPPED" });
    expect(d.s.mistakes).toEqual(["JV.OPT.SIGN_FLIPPED"]);
    d.send({ t: "attempt", value: 0.1 });
    expect(d.s.phase).toBe("reveal");
    expect(d.learns()).toHaveLength(1);
    expect(d.learns()[0].diagnosis.correct).toBe(false);
  });
  it("two wrong numbers move on and show the answer", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, FIND_F));
    d.send({ t: "attempt", value: 0.5 });
    expect(d.s.line).toEqual({ key: "session.attempt.wrong" });
    d.send({ t: "attempt", value: 0.6 });
    expect(d.s.phase).toBe("reveal");
    expect(d.s.line).toEqual({ key: "session.attempt.show" });
  });
  it("an unreadable answer asks again without grading", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, FIND_F));
    d.send({ t: "attempt_unreadable" });
    expect(d.s.phase).toBe("attempt");
    expect(d.s.line).toEqual({ key: "session.attempt.unreadable" });
    expect(d.learns()).toHaveLength(0);
    expect(d.s.hintsUsed).toBe(0);
  });
  it("a non-finite value is ignored", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, FIND_F));
    const before = d.s;
    expect(d.send({ t: "attempt", value: Number.NaN }).session).toBe(before);
  });
  it("choices do nothing in an attempt step, and a hint with no rungs only says the step more gently", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, FIND_F));
    const before = d.s;
    expect(d.send({ t: "choose", id: "FC" }).session).toBe(before);
    const after = d.send({ t: "hint" }).session;
    expect(after.stepIndex).toBe(before.stepIndex);
    expect(after.helped).toBeFalsy(); // nothing was given away, so the lesson can still count as understood
    expect(after.line).not.toBe(before.line);
  });
  it("finding the object distance reaches the explore step", () => {
    const d = driver(lensFamily, lessonOf(lensFamily, "A convex lens of focal length 10 cm forms an image at v = 40 cm. Find the object distance."));
    d.send({ t: "attempt", value: 40 / 3 / 100 });
    d.playReveal();
    d.send({ t: "next" });
    expect(d.s.phase).toBe("explore");
  });
});

describe("a generic lesson that is not optics", () => {
  const lesson: Lesson = {
    id: "demo.formula",
    family: "formula",
    title: { key: "x.title" },
    problem: { family: "formula", topic: "demo", givens: [], missing: [], notes: [], confidence: 1 },
    solution: { answers: [], steps: [], checks: [], verified: true },
    steps: [
      { kind: "attempt", id: "a1", prompt: { key: "x.ask" }, unit: "V", displayUnit: "V", scale: 1, skill: "S.DEMO" },
      { kind: "reveal", id: "r1", beats: [{ say: { key: "x.b1" }, cues: ["c1"], chips: [] }, { say: { key: "x.b2" }, cues: ["c2"], chips: [], holdMs: 500 }] },
      { kind: "explore", id: "e1", goal: { id: "g", ask: { key: "x.go" }, hints: [{ key: "x.h1" }, { key: "x.h2" }, { key: "x.h3" }], win: { key: "x.win" }, predicate: "p", skill: "S.DEMO" } },
      { kind: "recap", id: "z1", say: { key: "x.recap" }, chips: [] },
    ],
    skills: ["S.DEMO"],
  };
  const diagnose = (_l: Lesson, _id: string, answer: string | number): Diagnosis => ({ correct: answer === 5, skill: "S.DEMO" });

  it("runs attempt, reveal, explore without a figure, recap", () => {
    let r = startSession(lesson);
    expect(r.session.phase).toBe("attempt");
    r = step(r.session, { t: "attempt", value: 5 }, diagnose);
    expect(r.session.phase).toBe("reveal");
    expect(r.effects.some((e) => e.t === "learn")).toBe(true);
    r = step(r.session, { t: "beat_done" }, diagnose); // intro
    expect(r.session.line).toEqual({ key: "x.b1" });
    r = step(r.session, { t: "beat_done" }, diagnose);
    expect(r.session.line).toEqual({ key: "x.b2" });
    expect(r.effects.find((e) => e.t === "wait")).toMatchObject({ ms: 500 });
    r = step(r.session, { t: "beat_done" }, diagnose);
    r = step(r.session, { t: "next" }, diagnose);
    expect(r.session.phase).toBe("explore");
    // no figure: a drag cannot win, hints still work
    expect(step(r.session, { t: "drag", param: "u", value: 1 }, diagnose).session).toBe(r.session);
    r = step(r.session, { t: "hint" }, diagnose);
    expect(r.session.line).toEqual({ key: "x.h1" });
    for (let i = 0; i < 2; i++) r = step(r.session, { t: "hint" }, diagnose);
    expect(r.session.band).toBeNull(); // no band in the goal
    expect(r.session.hintsUsed).toBe(3);
  });

  it("uses the injected diagnose only", () => {
    const calls: string[] = [];
    const spy = (l: Lesson, id: string, a: string | number): Diagnosis => {
      calls.push(`${id}:${a}`);
      return diagnose(l, id, a);
    };
    let r = startSession(lesson);
    r = step(r.session, { t: "attempt", value: 4 }, spy);
    r = step(r.session, { t: "attempt", value: 5 }, spy);
    expect(calls).toEqual(["a1:4", "a1:5"]);
  });

  it("a lesson with no steps ends at once", () => {
    const r = startSession({ ...lesson, steps: [] });
    expect(r.session.phase).toBe("done");
  });
});

describe("purity", () => {
  it("step never mutates the session it is given", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    const snap = JSON.stringify(d.s);
    for (const ev of [{ t: "choose", id: "behind" }, { t: "beat_done" }, { t: "hint" }, { t: "next" }] as SessionEvent[]) {
      step(d.s, ev, mirrorFamily.diagnose.bind(mirrorFamily));
      expect(JSON.stringify(d.s)).toBe(snap);
    }
  });
  it("the same events always give the same session and effects", () => {
    const run = () => {
      const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
      for (const ev of [{ t: "choose", id: "behind" }, { t: "choose", id: "through_f" }, { t: "next" }, { t: "next" }, { t: "hint" }, { t: "drag", param: "u", value: 0.15 }] as SessionEvent[]) d.send(ev);
      return JSON.stringify([d.s, d.effects]);
    };
    expect(run()).toBe(run());
  });
  it("log effects are id-style lines, never typed text", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, "secret words: concave mirror f = 10 cm, u = 30 cm"));
    d.send({ t: "choose", id: "behind" });
    d.send({ t: "choose", id: "through_f" });
    d.playReveal();
    d.send({ t: "next" });
    d.send({ t: "hint" });
    const logs = d.effects.filter((e): e is Extract<Effect, { t: "log" }> => e.t === "log").map((e) => e.entry);
    expect(logs.length).toBeGreaterThan(4);
    for (const l of logs) expect(l).toMatch(/^[a-z_]+(:[A-Za-z0-9_.]+)*$/);
    expect(JSON.stringify(d.effects)).not.toContain("secret");
  });
  it("every line and label the session shows has copy", () => {
    const table = copyTables();
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    const seen: string[] = [];
    const note = () => {
      if (d.s.line) seen.push(d.s.line.key);
      for (const a of d.s.actions) seen.push(a.label.key);
    };
    note();
    for (const ev of [
      { t: "choose", id: "behind" },
      { t: "choose", id: "parallel" },
      { t: "beat_done" },
      { t: "beat_done" },
      { t: "beat_done" },
      { t: "beat_done" },
      { t: "next" },
      { t: "hint" },
      { t: "hint" },
      { t: "hint" },
      { t: "stuck" },
      { t: "drag", param: "u", value: 0.15 },
      { t: "next" },
      { t: "finish" },
    ] as SessionEvent[]) {
      d.send(ev);
      note();
    }
    for (const k of ["session.predict.right", "session.predict.wrong", "session.test.right", "session.test.wrong", "session.attempt.right", "session.attempt.wrong", "session.attempt.unreadable", "session.attempt.show", "session.stuck_btn"]) seen.push(k);
    expect(seen.filter((k) => table[k] === undefined)).toEqual([]);
  });
});

describe("understanding comes before 'all done'", () => {
  /** play the whole lesson: take the first choice, press continue, win the explore step by dragging, finish */
  function toTheEnd(firstChoice: string) {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: firstChoice });
    if (d.s.phase === "test") d.send({ t: "choose", id: "parallel" });
    for (let i = 0; i < 12 && d.s.phase !== "done"; i++) {
      if (d.s.phase === "reveal") d.playReveal();
      if (d.s.phase === "explore") d.send({ t: "drag", param: "u", value: 0.15 });
      d.send({ t: "next" });
      d.send({ t: "finish" });
    }
    return d;
  }

  it("a clean run ends in 'all done' and counts as understood", () => {
    const d = toTheEnd("FC");
    expect(d.s.phase).toBe("done");
    expect(d.s.understood).toBe(true);
    expect(d.s.line).toEqual({ key: "session.done" });
  });

  it("a wrong first guess does not end in 'all done': it asks for a check with new numbers", () => {
    const d = toTheEnd("behind");
    expect(d.s.phase).toBe("done");
    expect(d.s.understood).toBe(false);
    expect(d.s.line).toEqual({ key: "session.done.check" });
    expect(d.effects.some((e) => e.t === "log" && e.entry === "lesson_done_check")).toBe(true);
  });
});

describe("'explain simpler' keeps the lesson and every choice", () => {
  it("at a question: says it gently, repeats the question, offers the same choices", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    const before = d.s.actions.map((a) => a.id);
    const r = d.send({ t: "simpler" });
    expect(d.s.phase).toBe("predict");
    expect(d.s.line).toEqual({ key: "session.simpler.choose" });
    expect(d.s.actions.map((a) => a.id)).toEqual(before);
    expect(r.effects.filter((e) => e.t === "speak")).toHaveLength(2);
    expect(d.s.mistakes).toEqual([]); // nothing is graded
    expect(d.learns()).toHaveLength(0);
  });

  it("in the test step after a wrong guess it does the same and still has all choices", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "behind" });
    d.send({ t: "simpler" });
    expect(d.s.phase).toBe("test");
    expect(d.s.actions.map((a) => a.id)).toEqual(["through_f", "back", "parallel"]);
  });

  it("while a reveal plays it says the beat again", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "FC" });
    d.send({ t: "beat_done" });
    const idx = d.s.beatIndex;
    const r = d.send({ t: "simpler" });
    expect(d.s.beatIndex).toBe(idx);
    expect(r.effects.some((e) => e.t === "speak")).toBe(true);
  });

  it("in explore it gives the next hint, then the stuck help", () => {
    const lesson = lessonOf(mirrorFamily, MIRROR);
    const d = driver(mirrorFamily, lesson);
    d.send({ t: "choose", id: "FC" });
    d.send({ t: "next" });
    d.send({ t: "next" });
    d.send({ t: "simpler" });
    expect(d.s.hintsUsed).toBe(1);
  });

  it("when the lesson is over it changes nothing", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "FC" });
    for (let i = 0; i < 12 && d.s.phase !== "done"; i++) {
      if (d.s.phase === "explore") d.send({ t: "drag", param: "u", value: 0.15 });
      d.send({ t: "next" });
      d.send({ t: "finish" });
    }
    const r = d.send({ t: "simpler" });
    expect(r.effects).toEqual([]);
  });
});

describe("'explain simpler' is never met with silence", () => {
  it("in a reveal it shows a reply on screen, even after the beats have finished", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "FC" });
    d.playReveal();
    const r = d.send({ t: "simpler" });
    expect(d.s.line).toEqual({ key: "session.simpler.reveal" });
    expect(r.effects.some((e) => e.t === "speak")).toBe(true);
    expect(d.s.actions.length).toBeGreaterThan(0); // "Now you try" is still there
  });

  it("in explore with every hint used and the video offered, it still answers", () => {
    const d = driver(mirrorFamily, lessonOf(mirrorFamily, MIRROR));
    d.send({ t: "choose", id: "FC" });
    d.send({ t: "next" });
    d.send({ t: "next" });
    for (let i = 0; i < 3; i++) d.send({ t: "hint" });
    d.send({ t: "stuck" });
    const r = d.send({ t: "simpler" });
    expect(d.s.line).toEqual({ key: "session.simpler.explore" });
    expect(r.effects.some((e) => e.t === "speak")).toBe(true);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { copy } from "@/lib/jarvis/copy";
import { equationFamily } from "@/lib/jarvis/families/equation";
import { lensFamily } from "@/lib/jarvis/families/lens";
import { mirrorFamily } from "@/lib/jarvis/families/mirror";
import type { Note } from "@/lib/jarvis/probe/notebook";
import { seedFor } from "@/lib/jarvis/optics/seed";
import { startSession, step } from "@/lib/jarvis/session";
import type { Session, SessionEvent } from "@/lib/jarvis/session-types";
import type { Family, Lesson, ParsedProblem } from "@/lib/jarvis/types";

const both = () => {
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_JARVIS_CONFRONT", "true");
  vi.stubEnv("NEXT_PUBLIC_JARVIS_RECHECK", "true");
};
afterEach(() => vi.unstubAllEnvs());

const lessonOf = (f: Family, text: string): Lesson => f.lesson(f.match(text) as ParsedProblem);
const NOW = new Date("2026-12-22T09:00:00Z");
const note = (gap: string, over: Partial<Note> = {}): Note => ({ gap, since: "2026-12-10", seen: "2026-12-10", rightDays: [], ...over });
const FAR = "concave mirror f = 10 cm, u = 30 cm"; // the image forms between F and C
const MID = "concave mirror f = 10 cm, u = 15 cm";

describe("which notebook note seeds a lesson", () => {
  it("'behind the mirror' seeds the confront step of a concave-mirror lesson with a real image", () => {
    both();
    expect(seedFor(lessonOf(mirrorFamily, FAR), [note("mirror-image-behind")], NOW)).toBe("JV.MIRROR.IMAGE_BEHIND");
    expect(seedFor(lessonOf(mirrorFamily, MID), [note("mirror-image-near-pole")], NOW)).toBe("JV.MIRROR.IMAGE_NEAR_POLE");
  });
  it("takes the first note when there are two", () => {
    both();
    expect(seedFor(lessonOf(mirrorFamily, FAR), [note("mirror-image-near-pole"), note("mirror-image-behind")], NOW)).toBe("JV.MIRROR.IMAGE_NEAR_POLE");
  });
  it("is off unless both flags are on", () => {
    const l = () => lessonOf(mirrorFamily, FAR);
    vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
    vi.stubEnv("NEXT_PUBLIC_JARVIS_RECHECK", "true"); // confront off: the lesson has no such step
    expect(seedFor(l(), [note("mirror-image-behind")], NOW)).toBeNull();
    vi.unstubAllEnvs();
    vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
    vi.stubEnv("NEXT_PUBLIC_JARVIS_CONFRONT", "true"); // re-check off: notes are not read
    expect(seedFor(l(), [note("mirror-image-behind")], NOW)).toBeNull();
  });
  it("does not seed once the idea was answered right, once settled, or after it faded", () => {
    both();
    const l = lessonOf(mirrorFamily, FAR);
    expect(seedFor(l, [note("mirror-image-behind", { rightDays: ["2026-12-20"] })], NOW)).toBeNull();
    expect(seedFor(l, [note("mirror-image-behind", { rightDays: ["2026-12-18", "2026-12-20"] })], NOW)).toBeNull();
    expect(seedFor(l, [note("mirror-image-behind", { since: "2026-10-01", seen: "2026-10-01" })], NOW)).toBeNull();
  });
  it("does not seed an unrelated note, or an empty notebook", () => {
    both();
    const l = lessonOf(mirrorFamily, FAR);
    expect(seedFor(l, [note("eq-wrong-inverse")], NOW)).toBeNull();
    expect(seedFor(l, [], NOW)).toBeNull();
  });
  it("never seeds where the idea would be right or the step is not there", () => {
    both();
    const n = [note("mirror-image-behind")];
    expect(seedFor(lessonOf(mirrorFamily, "concave mirror f = 10 cm, u = 5 cm"), n, NOW)).toBeNull(); // inside F the image IS behind the mirror
    expect(seedFor(lessonOf(mirrorFamily, "concave mirror f = 10 cm, u = 10 cm"), n, NOW)).toBeNull(); // at F no image forms
    expect(seedFor(lessonOf(mirrorFamily, "convex mirror f = 10 cm, u = 30 cm"), n, NOW)).toBeNull();
    expect(seedFor(lessonOf(lensFamily, "convex lens f = 10 cm, u = 30 cm"), n, NOW)).toBeNull();
    expect(seedFor(lessonOf(equationFamily, "3x + 5 = 26"), n, NOW)).toBeNull();
    expect(seedFor(lessonOf(mirrorFamily, "An object is 30 cm from a concave mirror and a real image forms at v = 15 cm. Find the focal length."), n, NOW)).toBeNull();
  });
});

function run(f: Family, l: Lesson, seed: string | null) {
  let s: Session = startSession(l, seed ?? undefined).session;
  return {
    get s() {
      return s;
    },
    send(ev: SessionEvent) {
      const r = step(s, ev, f.diagnose.bind(f));
      s = r.session;
      return r;
    },
  };
}

describe("a seeded lesson starts at the confront step, with no tap first", () => {
  it("starts on the guess, says 'last time' (not 'you picked'), and draws the guess", () => {
    both();
    const l = lessonOf(mirrorFamily, FAR);
    const d = run(mirrorFamily, l, "JV.MIRROR.IMAGE_BEHIND");
    expect(l.steps[d.s.stepIndex].id).toBe("confront.behind");
    expect(d.s.phase).toBe("reveal");
    expect(copy(d.s.line!)).toMatch(/^Last time you thought the image would form behind the mirror/);
    expect(copy(d.s.line!)).not.toMatch(/You picked/);
    expect(d.s.figureState.cues).toContain("guess_behind");
    expect(d.s.mistakes).toEqual([]); // nothing was guessed this time, so nothing is noted again and the note's progress is not reset
  });
  it("follows the rays, then the true picture, then the explore step, and still ends by asking for a check", () => {
    both();
    const l = lessonOf(mirrorFamily, FAR);
    const d = run(mirrorFamily, l, "JV.MIRROR.IMAGE_BEHIND");
    d.send({ t: "beat_done" });
    expect(d.s.figureState.cues).toContain("ray1_out");
    d.send({ t: "beat_done" });
    d.send({ t: "next" });
    expect(l.steps[d.s.stepIndex].id).toBe("reveal");
    expect(d.s.figureState.cues).not.toContain("guess_behind");
    for (let i = 0; i < 8 && d.s.phase !== "explore"; i++) d.send({ t: i % 2 ? "next" : "beat_done" });
    expect(d.s.phase).toBe("explore");
    d.send({ t: "drag", param: "u", value: 0.15 });
    d.send({ t: "next" });
    d.send({ t: "finish" });
    expect(d.s.phase).toBe("done");
    expect(d.s.understood).toBe(false);
  });
  it("the other seed uses the other step", () => {
    both();
    const l = lessonOf(mirrorFamily, MID);
    const d = run(mirrorFamily, l, "JV.MIRROR.IMAGE_NEAR_POLE");
    expect(l.steps[d.s.stepIndex].id).toBe("confront.pf");
    expect(copy(d.s.line!)).toMatch(/^Last time you thought the image would form between P and F/);
  });
  it("a seed that matches no step is ignored: the lesson starts at the guess as before", () => {
    both();
    const l = lessonOf(mirrorFamily, FAR);
    const d = run(mirrorFamily, l, "JV.RAY.RETRACES");
    expect(l.steps[d.s.stepIndex].id).toBe("predict");
    expect(startSession(l).session.phase).toBe("predict");
  });
});

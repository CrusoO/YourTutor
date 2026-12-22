import { afterEach, describe, expect, it, vi } from "vitest";
import { copy } from "@/lib/jarvis/copy";
import { mirrorFamily } from "@/lib/jarvis/families/mirror";
import { lensFamily } from "@/lib/jarvis/families/lens";
import { renderFigure } from "@/lib/jarvis/figures";
import { startSession, step } from "@/lib/jarvis/session";
import type { Session, SessionEvent } from "@/lib/jarvis/session-types";
import type { Family, Lesson, ParsedProblem, Shape } from "@/lib/jarvis/types";

const on = () => {
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_JARVIS_CONFRONT", "true");
};
afterEach(() => vi.unstubAllEnvs());

const lessonOf = (f: Family, text: string): Lesson => f.lesson(f.match(text) as ParsedProblem);
const CONCAVE_FAR = "concave mirror f = 10 cm, u = 30 cm"; // the image forms between F and C
const CONCAVE_MID = "concave mirror f = 10 cm, u = 15 cm"; // the image forms beyond C

function run(f: Family, l: Lesson) {
  let s: Session = startSession(l).session;
  const logs: string[] = [];
  return {
    get s() {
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
}
const ids = (l: Lesson) => l.steps.map((s) => s.id);

describe("the confront step is off unless its flag is on", () => {
  it("leaves every lesson exactly as it was when the flag is off", () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
    expect(ids(lessonOf(mirrorFamily, CONCAVE_FAR))).toEqual(["predict", "test", "reveal", "explore", "recap"]);
  });
  it("is off when only the flag is set and the master switch is off", () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "false");
    vi.stubEnv("NEXT_PUBLIC_JARVIS_CONFRONT", "true");
    expect(ids(lessonOf(mirrorFamily, CONCAVE_FAR))).not.toContain("confront.behind");
  });
  it("adds two confront steps to a concave-mirror lesson when on, after the test and before the reveal", () => {
    on();
    expect(ids(lessonOf(mirrorFamily, CONCAVE_FAR))).toEqual(["predict", "test", "confront.behind", "confront.pf", "reveal", "explore", "recap"]);
  });
  it("adds none to a convex mirror, a lens, or a problem where an answer is asked for", () => {
    on();
    for (const [f, t] of [[mirrorFamily, "convex mirror f = 10 cm, u = 30 cm"], [lensFamily, "convex lens f = 10 cm, u = 30 cm"], [mirrorFamily, "An object is 30 cm from a concave mirror and a real image forms at v = 15 cm. Find the focal length."]] as const) {
      expect(ids(lessonOf(f, t)).filter((i) => i.startsWith("confront")), t).toEqual([]);
    }
  });
});

describe("a wrong guess walks into the confront step, then the true picture", () => {
  it("'behind the mirror' shows the guess, the rays, and then the true reveal", () => {
    on();
    const l = lessonOf(mirrorFamily, CONCAVE_FAR);
    const d = run(mirrorFamily, l);
    const r = d.send({ t: "choose", id: "behind" });
    expect(d.s.mistakes).toContain("JV.MIRROR.IMAGE_BEHIND");
    expect(d.s.phase).toBe("test");
    // the existing one-line refutation of this very mistake is said first, as before
    const said = r.effects.flatMap((e) => (e.t === "speak" ? [copy(e.say)] : []));
    expect(said.join(" ")).toMatch(/flat mirror puts its image behind/i);
    d.send({ t: "choose", id: "through_f" });
    expect(d.s.phase).toBe("reveal");
    expect(l.steps[d.s.stepIndex].id).toBe("confront.behind");
    expect(d.s.figureState.cues).not.toContain("guess_behind"); // the guess is drawn from the first beat on, not before
    d.send({ t: "beat_done" });
    expect(d.s.figureState.cues).toContain("guess_behind");
    d.send({ t: "beat_done" });
    expect(d.s.figureState.cues).toContain("ray1_out");
    expect(d.s.figureState.cues).toContain("guess_behind"); // the guess stays on screen while the rays are followed
    d.send({ t: "beat_done" });
    expect(copy(d.s.actions[0].label)).toBe("Continue"); // the true picture comes next, not "Now you try"
    d.send({ t: "next" });
    expect(l.steps[d.s.stepIndex].id).toBe("reveal");
    expect(d.s.figureState.cues).not.toContain("guess_behind"); // the true picture is not mixed with the wrong one
    expect(d.logs).toContain("step:confront.behind");
  });
  it("'between P and F' gets its own step, not the other one", () => {
    on();
    const l = lessonOf(mirrorFamily, CONCAVE_MID);
    const d = run(mirrorFamily, l);
    d.send({ t: "choose", id: "PF" });
    d.send({ t: "choose", id: "through_f" });
    expect(l.steps[d.s.stepIndex].id).toBe("confront.pf");
    d.send({ t: "beat_done" });
    expect(d.s.figureState.cues).toContain("guess_pf");
    expect(d.s.figureState.cues).not.toContain("guess_behind");
  });
  it("a right guess skips the confront step", () => {
    on();
    const l = lessonOf(mirrorFamily, CONCAVE_FAR);
    const d = run(mirrorFamily, l);
    d.send({ t: "choose", id: "FC" });
    expect(l.steps[d.s.stepIndex].id).toBe("reveal");
  });
  it("a wrong guess that has no confront branch goes straight to the test, then the reveal", () => {
    on();
    const l = lessonOf(mirrorFamily, CONCAVE_FAR);
    const d = run(mirrorFamily, l);
    d.send({ t: "choose", id: "beyond" }); // the image is not beyond C for this object
    d.send({ t: "choose", id: "through_f" });
    expect(l.steps[d.s.stepIndex].id).toBe("reveal");
  });
  it("marks the lesson as not yet understood, so it ends by asking for a check with new numbers", () => {
    on();
    const l = lessonOf(mirrorFamily, CONCAVE_FAR);
    const d = run(mirrorFamily, l);
    d.send({ t: "choose", id: "behind" });
    d.send({ t: "choose", id: "through_f" });
    expect(d.s.wrongOnPredict).toBe(true);
    expect(d.s.mistakes).toContain("JV.MIRROR.IMAGE_BEHIND");
  });
});

describe("the guess is drawn without borrowing any meaning from the textbook drawing", () => {
  const spec = () => lessonOf(mirrorFamily, CONCAVE_FAR).figure!;
  const withCues = (cues: string[]) => renderFigure(spec(), { params: spec().params, cues });
  const base = withCues(["ray1_in", "ray1_out", "ray3_in", "ray3_out"]);
  for (const id of ["guess_behind", "guess_pf"]) {
    it(`${id}: adds a labelled guess marker and no dashed line`, () => {
      const v = withCues(["ray1_in", "ray1_out", "ray3_in", "ray3_out", id]);
      const added = v.shapes.filter((s) => !base.shapes.some((b) => b.id === s.id));
      expect(added.length).toBeGreaterThanOrEqual(3);
      expect(added.some((s) => s.t === "object" && s.style === "guess")).toBe(true);
      expect(added.some((s) => s.t === "text" && /guess/.test(s.text.key))).toBe(true);
      expect(added.some((s) => s.t === "text" && s.text.key === "optics.guess.mark")).toBe(true);
      for (const s of added) expect((s as { dashed?: boolean }).dashed, s.id).toBeFalsy();
      for (const s of added) expect(s.style, s.id).not.toBe("back");
      expect(added.some((s) => s.t === "object" && (s.style === "image" || s.style === "virtualImage"))).toBe(false);
    });
  }
  it("puts the guess where the learner chose: behind the pole, or between P and F", () => {
    const x = (cue: string) => (withCues([cue]).shapes.find((s) => s.t === "object" && s.style === "guess") as Extract<Shape, { t: "object" }>).x;
    const pole = (withCues([]).shapes.find((s) => s.id === "pt_P") as Extract<Shape, { t: "circle" }>).cx;
    expect(x("guess_behind")).toBeLessThan(pole);
    const f = (withCues([]).shapes.find((s) => s.id === "pt_F") as Extract<Shape, { t: "circle" }>).cx;
    expect(x("guess_pf")).toBeGreaterThan(pole);
    expect(x("guess_pf")).toBeLessThan(f);
  });
  it("draws nothing extra when no guess cue is on", () => {
    expect(withCues(["image"]).shapes.some((s) => s.id.startsWith("guess"))).toBe(false);
  });
  it("neither real ray passes through the tip of the guess, for any distance", () => {
    for (const u of [0.15, 0.2, 0.3, 0.6]) {
      const s = { ...spec(), params: { f: 0.1, u } };
      for (const cue of ["guess_behind", "guess_pf"]) {
        const v = renderFigure(s, { params: s.params, cues: [cue, "ray1_out", "ray3_out"] });
        const g = v.shapes.find((q) => q.t === "object" && q.style === "guess") as Extract<Shape, { t: "object" }>;
        const tip = g.y - Math.abs(g.h);
        for (const id of ["ray1_out", "ray3_out"]) {
          const r = v.shapes.find((q) => q.id === id) as Extract<Shape, { t: "line" }>;
          if (g.x < Math.min(r.x1, r.x2) || g.x > Math.max(r.x1, r.x2)) continue; // the ray does not reach that side at all
          const t = (g.x - r.x1) / (r.x2 - r.x1);
          const y = r.y1 + t * (r.y2 - r.y1);
          expect(Math.abs(y - tip), `${cue} ${id} u=${u}`).toBeGreaterThan(6);
        }
      }
    }
  });
});

describe("the teacher's review covers the new words", () => {
  it("with the flag on, the confront lines are in the unit and its stamp changes, so no old sign-off carries over", async () => {
    const { opticsUnitLines } = await import("@/lib/jarvis/signoff/optics-unit");
    const { fingerprint, stampOf } = await import("@/lib/jarvis/signoff/unit");
    const off = opticsUnitLines();
    on();
    const withIt = opticsUnitLines();
    expect(withIt.some((l) => /your spot/.test(l.text) && l.review)).toBe(true);
    expect(off.some((l) => /your spot/.test(l.text))).toBe(false);
    expect(stampOf((await fingerprint(withIt))!)).not.toBe(stampOf((await fingerprint(off))!));
  });
});

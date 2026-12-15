import type { Diagnosis, FigureSpec, FigureState, FigureView, LearnerState, Lesson, ParsedProblem, Route, Say } from "@/lib/jarvis/types";
import type { Effect, Session, SessionAction, SessionEvent, StepResult } from "@/lib/jarvis/session-types";
import type { JarvisDeps } from "@/lib/jarvis/ui/deps";

/** Test-only copy: the fixtures use their own keys so tests do not depend on other builders' wording. */
export const TEST_COPY: Record<string, string> = {
  "t.title": "Fixture lesson",
  "t.read": "I read: a candle 20 cm from a mirror.",
  "t.zone.a": "Zone A",
  "t.zone.b": "Zone B",
  "t.predict": "Where will it form?",
  "t.beat": "Here is why: the rays meet.",
  "t.explore": "Move the candle until the image is big.",
  "t.hint1": "First hint text.",
  "t.hint2": "Second hint text.",
  "t.hint3": "Third hint text.",
  "t.win": "Yes, that is big.",
  "t.recap": "Closer means bigger.",
  "t.drag": "Candle position",
  "t.alt": "A mirror and a candle",
  "t.next": "Continue",
  "t.finish": "Finish",
  "t.step1": "Use the mirror formula",
  "t.attempt": "How far is the image?",
  "t.ok": "Good, that matches.",
  "t.again": "Not a number yet. Try again.",
  "t.missing": "How far is the candle, in cm?",
  "t.choice.mirror": "A mirror",
  "t.choice.lens": "A lens",
  "t.ambig": "Mirror or lens?",
  "t.hello": "Hello there.",
  "t.safe": "I am here. Please talk to someone you trust.",
  "t.readout.l": "Image distance",
  "t.readout.v": "30 cm",
  "t.rule": "Parallel rays meet at F",
};

export const s = (key: string, params?: Record<string, string | number>): Say => (params ? { key, params } : { key });

export const problem = (missing = false): ParsedProblem => ({
  family: "mirror",
  topic: "concave_mirror",
  givens: [],
  missing: missing ? [{ key: "u", label: s("t.missing"), unit: "m", displayUnit: "cm", scale: 0.01 }] : [],
  notes: ["Read 20 cm as the candle distance."],
  confidence: 0.9,
});

export const figureSpec: FigureSpec = {
  id: "fake",
  params: { u: 0.2 },
  drag: { param: "u", min: 0.1, max: 0.5, step: 0.05, label: s("t.drag") },
};

export function lesson(kind: "figure" | "attempt" = "figure"): Lesson {
  return {
    id: "fx",
    family: "mirror",
    title: s("t.title"),
    problem: problem(),
    solution: {
      answers: [{ symbol: "v", value: 0.3, unit: "m", shown: "30 cm" }],
      steps: [{ say: s("t.step1"), math: "1/v = 1/f - 1/u" }],
      checks: [
        { id: "substitute_back", ok: true, detail: "Putting 30 cm back in gives the same f." },
        { id: "units", ok: false, detail: "Units were not all SI." },
      ],
      verified: false,
    },
    figure: kind === "figure" ? figureSpec : undefined,
    steps:
      kind === "figure"
        ? [
            { kind: "predict", id: "p1", prompt: s("t.predict"), choices: [{ id: "a", label: s("t.zone.a") }, { id: "b", label: s("t.zone.b") }], tapZones: true, skill: "JV.T.ONE" },
            { kind: "reveal", id: "r1", beats: [{ say: s("t.beat"), cues: ["ray", "readouts"], chips: [{ say: s("t.rule"), rule: true }] }] },
            { kind: "explore", id: "e1", goal: { id: "g", ask: s("t.explore"), hints: [s("t.hint1"), s("t.hint2"), s("t.hint3")], win: s("t.win"), predicate: "win", band: { from: 0.3, to: 0.5 }, skill: "JV.T.TWO" } },
            { kind: "recap", id: "c1", say: s("t.recap"), chips: [] },
          ]
        : [
            { kind: "attempt", id: "a1", prompt: s("t.attempt"), unit: "m", displayUnit: "cm", scale: 0.01, skill: "JV.T.ONE" },
            { kind: "recap", id: "c1", say: s("t.recap"), chips: [] },
          ],
    skills: ["JV.T.ONE", "JV.T.TWO"],
  };
}

export function renderFigure(spec: FigureSpec, state: FigureState): FigureView {
  const u = state.params.u ?? spec.params.u;
  const x = 20 + u * 600;
  return {
    viewBox: { w: 420, h: 240 },
    alt: s("t.alt"),
    shapes: [
      { t: "line", id: "axis", x1: 0, y1: 130, x2: 420, y2: 130, style: "axis" },
      { t: "object", id: "candle", x, y: 130, h: 22, style: "object" },
      { t: "line", id: "ray", x1: x, y1: 108, x2: 20, y2: 108, style: "ray1", cue: "ray" },
      { t: "text", id: "lbl", x: 20, y: 120, text: s("t.zone.a"), style: "label" },
    ],
    zones: [
      { id: "a", x: 10, y: 150, w: 100, h: 30, label: s("t.zone.a") },
      { id: "b", x: 120, y: 150, w: 100, h: 30, label: s("t.zone.b") },
    ],
    readouts: [{ label: s("t.readout.l"), value: s("t.readout.v") }],
    handle: { x: x - 18, y: 80, w: 36, h: 60 },
    predicates: { win: u >= 0.3 },
  };
}

const diag = (id: string, answer: string | number): Diagnosis => ({ correct: id === "p1" ? answer === "a" : true, skill: "JV.T.ONE", misconception: id === "p1" && answer !== "a" ? "JV.T.MIS" : undefined });

function base(lesson: Lesson): Session {
  return {
    lesson, stepIndex: 0, phase: "predict", line: null, chips: [], actions: [], figureState: { params: { ...(lesson.figure?.params ?? {}) }, cues: [] },
    tapZones: false, beatIndex: 0, hintsUsed: 0, band: null, won: false, wrongOnPredict: false, videoOffered: false, attemptSpec: null, mistakes: [],
  };
}

function enter(session: Session, index: number): StepResult {
  const st = session.lesson.steps[index];
  const next: Session = { ...session, stepIndex: index, hintsUsed: 0, band: null, won: false, tapZones: false, actions: [], chips: [], attemptSpec: null, videoOffered: false };
  const effects: Effect[] = [];
  if (st.kind === "predict") {
    Object.assign(next, { phase: "predict", line: st.prompt, tapZones: !!st.tapZones, actions: st.choices.map((c): SessionAction => ({ id: c.id, label: c.label, kind: "choice", event: { t: "choose", id: c.id } })) });
    effects.push({ t: "speak", say: st.prompt });
  } else if (st.kind === "attempt") {
    Object.assign(next, { phase: "attempt", line: st.prompt, attemptSpec: { unit: st.unit, displayUnit: st.displayUnit, scale: st.scale } });
  } else if (st.kind === "reveal") {
    const b = st.beats[0];
    Object.assign(next, { phase: "reveal", line: b.say, chips: b.chips, figureState: { ...session.figureState, cues: [...session.figureState.cues, ...b.cues] } });
    effects.push({ t: "speak", say: b.say }, { t: "wait", ms: 400, then: { t: "beat_done" } });
  } else if (st.kind === "explore") {
    Object.assign(next, { phase: "explore", line: st.goal.ask });
  } else if (st.kind === "recap") {
    Object.assign(next, { phase: "recap", line: st.say, actions: [{ id: "fin", label: s("t.finish"), kind: "primary", event: { t: "finish" } }] });
  }
  return { session: next, effects };
}

/** A small stand-in for the real reducer: enough to drive every screen state. */
export function startSession(l: Lesson): StepResult {
  return enter(base(l), 0);
}

export function step(session: Session, ev: SessionEvent, diagnose: (id: string, a: string | number) => Diagnosis): StepResult {
  const st = session.lesson.steps[session.stepIndex];
  switch (ev.t) {
    case "choose": {
      const d = diagnose(st.id, ev.id);
      const r = enter(session, session.stepIndex + 1);
      r.effects.unshift({ t: "learn", diagnosis: d, stepId: st.id, hintsUsed: 0 });
      return r;
    }
    case "attempt": {
      const d = diagnose(st.id, ev.value);
      const r = enter(session, session.stepIndex + 1);
      r.effects.unshift({ t: "learn", diagnosis: d, stepId: st.id, hintsUsed: 0 });
      return r;
    }
    case "attempt_unreadable":
      return { session: { ...session, line: s("t.again") }, effects: [] };
    case "simpler":
      return { session: { ...session, line: { key: "session.simpler.choose" } }, effects: [] };
    case "beat_done":
      return enter(session, session.stepIndex + 1);
    case "drag": {
      const params = { ...session.figureState.params, [ev.param]: ev.value };
      const won = ev.value >= 0.3;
      return {
        session: { ...session, figureState: { ...session.figureState, params }, won, line: won ? s("t.win") : session.line, actions: won ? [{ id: "n", label: s("t.next"), kind: "primary", event: { t: "next" } }] : [] },
        effects: [],
      };
    }
    case "hint": {
      const n = Math.min(3, session.hintsUsed + 1);
      const goal = (st as Extract<typeof st, { kind: "explore" }>).goal;
      return { session: { ...session, hintsUsed: n, line: goal.hints[n - 1], band: n === 3 ? goal.band ?? null : null }, effects: [] };
    }
    case "stuck":
      return { session: { ...session, videoOffered: true }, effects: [] };
    case "next":
      return enter(session, session.stepIndex + 1);
    case "finish":
      return { session: { ...session, phase: "done", actions: [], line: s("t.recap") }, effects: [] };
    default:
      return { session, effects: [] };
  }
}

export function fakeLearner(): JarvisDeps["learner"] & { saved: LearnerState[] } {
  const empty = (): LearnerState => ({ v: 1, skills: {}, mistakes: {}, lessons: 0 });
  let store = empty();
  const saved: LearnerState[] = [];
  return {
    saved,
    load: () => store,
    apply: (state, e) => {
      const p = e.diagnosis.correct ? 0.6 : 0.2;
      return {
        ...state,
        skills: { ...state.skills, [e.diagnosis.skill]: { p, n: (state.skills[e.diagnosis.skill]?.n ?? 0) + 1 } },
        mistakes: e.diagnosis.misconception ? { ...state.mistakes, [e.diagnosis.misconception]: (state.mistakes[e.diagnosis.misconception] ?? 0) + 1 } : state.mistakes,
      };
    },
    save: (st) => {
      store = st;
      saved.push(st);
    },
    reset: () => {
      store = empty();
      return store;
    },
  };
}

export function fakeDeps(over: Partial<JarvisDeps> = {}, kind: "figure" | "attempt" = "figure"): JarvisDeps & { routed: string[]; learnerFake: ReturnType<typeof fakeLearner> } {
  const routed: string[] = [];
  const learnerFake = fakeLearner();
  const deps: JarvisDeps = {
    route: (text, ctx): Route => {
      routed.push(text + (ctx.prefer ? `|${ctx.prefer}` : ""));
      if (ctx.screen(text) === "distress") return { kind: "safety", reason: "distress", say: s("t.safe"), helplineShown: true };
      if (/^hi\b/i.test(text)) return { kind: "greeting", reason: "greeting", say: s("t.hello") };
      if (/ambig/i.test(text) && !ctx.prefer) return { kind: "ambiguous", reason: "tie", choices: [{ id: "mirror", label: s("t.choice.mirror") }, { id: "lens", label: s("t.choice.lens") }] };
      return { kind: "solve", reason: "ok", problem: problem(/missing/i.test(text)) };
    },
    complete: (p, key, value) => ({ ...p, givens: [...p.givens, { symbol: key, value, unit: "m", shown: String(value) }], missing: [] }),
    readBack: () => s("t.read"),
    buildLesson: () => lesson(kind),
    diagnose: (_l, id, a) => diag(id, a),
    startSession,
    step,
    renderFigure,
    learner: learnerFake,
    loadScreen: async () => (t) => (/kill myself/i.test(t) ? "distress" : "ok"),
    ...over,
  };
  return Object.assign(deps, { routed, learnerFake });
}

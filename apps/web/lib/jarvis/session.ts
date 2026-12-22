import type { Diagnosis, FigureState, Lesson, LessonStep, Say } from "./types";
import type { Effect, Phase, Session, SessionAction, SessionEvent, StepResult } from "./session-types";
import { renderFigure } from "./figures";

/**
 * The lesson runner as a pure reducer. It knows nothing about mirrors or maths: it walks LessonStep data, asks the
 * injected `diagnose` to grade each decision, and asks the figure whether a goal predicate is true. No timers, storage,
 * randomness or clock: waiting is an effect the screen carries out and answers with a `beat_done` event.
 */

export type DiagnoseFn = (lesson: Lesson, stepId: string, answer: string | number) => Diagnosis;

const HOLD_DEFAULT_MS = 3000;
const INTRO_MS = 1800;
export const MAX_HINTS = 3;
export const MAX_WRONG_ATTEMPTS = 2;

const say = (key: string, params?: Record<string, string | number>): Say => (params ? { key, params } : { key });

function figureStart(lesson: Lesson): FigureState {
  return { params: { ...(lesson.figure?.params ?? {}) }, cues: [] };
}

function withCues(fs: FigureState, cues: string[]): FigureState {
  const next = fs.cues.slice();
  for (const c of cues) if (!next.includes(c)) next.push(c);
  return { params: fs.params, cues: next };
}

function phaseOf(step: LessonStep | undefined): Phase {
  return step ? step.kind : "done";
}

function act(id: string, label: Say, kind: SessionAction["kind"], event: SessionEvent): SessionAction {
  return { id, label, kind, event };
}

function speak(s: Say): Effect {
  return { t: "speak", say: s };
}

function addMistake(list: string[], d: Diagnosis): string[] {
  return d.misconception && !list.includes(d.misconception) ? [...list, d.misconception] : list;
}

function hintAction(): SessionAction {
  return act("hint", say("session.hint"), "secondary", { t: "hint" });
}

function exploreActions(hintsUsed: number): SessionAction[] {
  const list: SessionAction[] = [];
  if (hintsUsed < MAX_HINTS) list.push(hintAction());
  list.push(act("stuck", say("session.stuck_btn"), "secondary", { t: "stuck" }));
  return list;
}

function blank(s: Session): Session {
  return {
    ...s,
    chips: [],
    actions: [],
    tapZones: false,
    beatIndex: 0,
    hintsUsed: 0,
    helpUsed: 0,
    band: null,
    won: false,
    videoOffered: false,
    attemptSpec: null,
  };
}

function showBeat(s: Session, k: number): StepResult {
  const step = s.lesson.steps[s.stepIndex];
  if (step?.kind !== "reveal") return { session: s, effects: [] };
  const beat = step.beats[k];
  const line = s.seeded && beat.seededSay ? beat.seededSay : beat.say;
  const next: Session = {
    ...s,
    phase: "reveal",
    beatIndex: k,
    line,
    chips: beat.chips,
    actions: [],
    figureState: withCues(s.figureState, beat.cues),
  };
  return { session: next, effects: [speak(line), { t: "wait", ms: beat.holdMs ?? HOLD_DEFAULT_MS, then: { t: "beat_done" } }] };
}

/** Move to step `index`. `preface` is said first (feedback from the step just graded). */
function enter(s0: Session, index: number, preface: Say[] = []): StepResult {
  const s = blank({ ...s0, stepIndex: index });
  const step = s.lesson.steps[index];
  const phase = phaseOf(step);
  const effects: Effect[] = [];
  if (!step) {
    // The lesson ends in "all done" only when there was no wrong turn. After one, Brownie asks for a check with new numbers instead:
    // being shown the answer is not the same as understanding it (the check itself lives on the screen, see ui.check.*).
    const understood = s.mistakes.length === 0 && !s.wrongOnPredict && !s.helped && !s.seeded;
    const closing = say(understood ? "session.done" : "session.done.check");
    const done: Session = { ...s, phase: "done", line: closing, stepIndex: s.lesson.steps.length, understood };
    return { session: done, effects: [...preface.map(speak), speak(closing), { t: "log", entry: understood ? "lesson_done" : "lesson_done_check" }] };
  }
  if (step.kind === "reveal" && step.onlyFor && !step.onlyFor.some((m) => s.mistakes.includes(m) || s.seeded === m)) return enter(s0, index + 1, preface); // not this learner's mistake
  switch (step.kind) {
    case "predict": {
      const all = [...step.choices, ...(step.nothingChoice ? [step.nothingChoice] : [])];
      const next: Session = {
        ...s,
        phase,
        line: step.prompt,
        tapZones: !!step.tapZones,
        actions: all.map((c) => act(c.id, c.label, "choice", { t: "choose", id: c.id })),
      };
      return { session: next, effects: [...preface.map(speak), speak(step.prompt), { t: "log", entry: `step:${step.id}` }] };
    }
    case "test": {
      const next: Session = {
        ...s,
        phase,
        line: step.prompt,
        figureState: withCues(s.figureState, step.cues),
        actions: step.choices.map((c) => act(c.id, c.label, "choice", { t: "choose", id: c.id })),
      };
      return { session: next, effects: [...preface.map(speak), speak(step.prompt), { t: "log", entry: `step:${step.id}` }] };
    }
    case "attempt": {
      const next: Session = { ...s, phase, line: step.prompt, attemptSpec: { unit: step.unit, displayUnit: step.displayUnit, scale: step.scale } };
      return { session: next, effects: [...preface.map(speak), speak(step.prompt), { t: "log", entry: `step:${step.id}` }] };
    }
    case "reveal": {
      effects.push({ t: "log", entry: `step:${step.id}` });
      if (step.clear?.length) s.figureState = { params: s.figureState.params, cues: s.figureState.cues.filter((c) => !step.clear!.includes(c)) };
      if (preface.length > 0) {
        const intro = preface[preface.length - 1];
        const next: Session = { ...s, phase, beatIndex: -1, line: intro };
        effects.push(speak(intro), { t: "wait", ms: INTRO_MS, then: { t: "beat_done" } });
        return { session: next, effects };
      }
      const first = showBeat({ ...s, phase }, 0);
      return { session: first.session, effects: [...effects, ...first.effects] };
    }
    case "explore": {
      const next: Session = { ...s, phase, line: step.goal.ask, actions: exploreActions(0) };
      return { session: next, effects: [...preface.map(speak), speak(step.goal.ask), { t: "log", entry: `step:${step.id}` }] };
    }
    case "recap": {
      const next: Session = {
        ...s,
        phase,
        line: step.say,
        chips: step.chips,
        actions: [act("finish", say("session.finish"), "primary", { t: "finish" })],
      };
      return { session: next, effects: [...preface.map(speak), speak(step.say), { t: "log", entry: `step:${step.id}` }] };
    }
  }
}

/** `seed` is a misconception id from a note kept on the device: when the lesson has a confront step for it, the lesson starts there instead of at the guess. */
export function startSession(lesson: Lesson, seed?: string): StepResult {
  const base: Session = {
    lesson,
    stepIndex: -1,
    phase: "done",
    line: null,
    chips: [],
    actions: [],
    figureState: figureStart(lesson),
    tapZones: false,
    beatIndex: 0,
    hintsUsed: 0,
    band: null,
    won: false,
    wrongOnPredict: false,
    videoOffered: false,
    attemptSpec: null,
    mistakes: [],
  };
  const at = seed ? lesson.steps.findIndex((st) => st.kind === "reveal" && st.onlyFor?.includes(seed)) : -1;
  if (at >= 0) return enter({ ...base, seeded: seed }, at);
  return enter(base, 0);
}

function currentStep(s: Session): LessonStep | undefined {
  return s.lesson.steps[s.stepIndex];
}

function ignore(s: Session): StepResult {
  return { session: s, effects: [] };
}

function learnEffect(d: Diagnosis, stepId: string, hintsUsed: number): Effect {
  return { t: "learn", diagnosis: d, stepId, hintsUsed };
}

/** After a graded predict or test decision: record it and move on. A right prediction skips the test step. */
function afterChoice(s: Session, step: Extract<LessonStep, { kind: "predict" | "test" }>, id: string, diagnose: DiagnoseFn): StepResult {
  const d = diagnose(s.lesson, step.id, id);
  const effects: Effect[] = [learnEffect(d, step.id, 0), { t: "log", entry: `${step.kind}:${id}:${d.correct ? "ok" : "miss"}` }];
  const mistakes = addMistake(s.mistakes, d);
  let nextIndex = s.stepIndex + 1;
  if (step.kind === "predict" && d.correct) {
    while (s.lesson.steps[nextIndex]?.kind === "test") nextIndex += 1;
  }
  const fallback = say(`session.${step.kind}.${d.correct ? "right" : "wrong"}`);
  const base: Session = { ...s, mistakes, wrongOnPredict: step.kind === "predict" ? !d.correct : s.wrongOnPredict };
  const moved = enter(base, nextIndex, [d.feedback ?? fallback]);
  return { session: moved.session, effects: [...effects, ...moved.effects] };
}

function onAttempt(s: Session, step: Extract<LessonStep, { kind: "attempt" }>, value: number, diagnose: DiagnoseFn): StepResult {
  const tries = s.hintsUsed; // in an attempt step this counts wrong tries
  const d = diagnose(s.lesson, step.id, value);
  const effects: Effect[] = [];
  if (tries === 0) effects.push(learnEffect(d, step.id, 0)); // one update per item: the first answer
  effects.push({ t: "log", entry: `attempt:${d.correct ? "ok" : "miss"}` });
  const mistakes = addMistake(s.mistakes, d);
  if (d.correct) {
    const moved = enter({ ...s, mistakes }, s.stepIndex + 1, [say("session.attempt.right")]);
    return { session: moved.session, effects: [...effects, ...moved.effects] };
  }
  if (tries + 1 >= MAX_WRONG_ATTEMPTS) {
    const moved = enter({ ...s, mistakes }, s.stepIndex + 1, [d.feedback ?? say("session.attempt.show")]);
    return { session: moved.session, effects: [...effects, ...moved.effects] };
  }
  const line = d.feedback ?? say("session.attempt.wrong");
  return { session: { ...s, mistakes, hintsUsed: tries + 1, line }, effects: [...effects, speak(line)] };
}

function onDrag(s: Session, step: Extract<LessonStep, { kind: "explore" }>, param: string, value: number): StepResult {
  const spec = s.lesson.figure;
  if (!spec?.drag || spec.drag.param !== param || !Number.isFinite(value)) return ignore(s);
  const clamped = Math.min(spec.drag.max, Math.max(spec.drag.min, value));
  const figureState: FigureState = { params: { ...s.figureState.params, [param]: clamped }, cues: s.figureState.cues };
  const moved: Session = { ...s, figureState };
  if (s.won) return { session: moved, effects: [] };
  const view = renderFigure(spec, figureState);
  if (!view.predicates[step.goal.predicate]) return { session: moved, effects: [] };
  const d: Diagnosis = { correct: true, skill: step.goal.skill };
  const won: Session = {
    ...moved,
    won: true,
    band: null,
    line: step.goal.win,
    actions: [act("next", say("session.continue"), "primary", { t: "next" })],
  };
  return { session: won, effects: [learnEffect(d, step.id, s.hintsUsed), speak(step.goal.win), { t: "log", entry: `explore:win:${s.hintsUsed}` }] };
}

function onHint(s: Session, step: Extract<LessonStep, { kind: "explore" }>): StepResult {
  if (s.won || s.hintsUsed >= MAX_HINTS) return ignore(s);
  const used = s.hintsUsed + 1;
  const line = step.goal.hints[used - 1];
  let figureState = s.figureState;
  let band = s.band;
  if (used === MAX_HINTS && step.goal.band) {
    band = step.goal.band;
    figureState = {
      params: { ...figureState.params, band_from: band.from, band_to: band.to },
      cues: withCues(figureState, ["band"]).cues,
    };
  }
  const next: Session = { ...s, hintsUsed: used, line, band, figureState, actions: exploreActions(used) };
  return { session: next, effects: [speak(line), { t: "log", entry: `hint:${used}` }] };
}

function onStuck(s: Session): StepResult {
  if (s.won || s.videoOffered) return ignore(s);
  const line = say("session.stuck");
  const next: Session = { ...s, videoOffered: true, line, actions: s.hintsUsed < MAX_HINTS ? [hintAction()] : [] };
  return { session: next, effects: [speak(line), { t: "log", entry: "stuck" }] };
}

/** Skip the rest of a reveal: every cue on, the last beat shown, ready for "Now you try". */
function finishReveal(s: Session, step: Extract<LessonStep, { kind: "reveal" }>): Session {
  const last = step.beats[step.beats.length - 1];
  const cues = step.beats.flatMap((b) => b.cues);
  return {
    ...s,
    beatIndex: step.beats.length,
    line: last?.say ?? s.line,
    chips: last?.chips ?? [],
    figureState: withCues(s.figureState, cues),
    // "Now you try" only when something to try follows; an explainer continues to its recap, and a confront step continues to the true picture
    actions: [act("next", say(["recap", "reveal"].includes(s.lesson.steps[s.stepIndex + 1]?.kind ?? "") ? "session.continue" : "session.next"), "primary", { t: "next" })],
  };
}

/**
 * "I am still stuck" in an attempt step: a ladder. Each ask gives one smaller step than the last (a nudge, then the next move, then
 * one more), never the answer. When the ladder is used up the worked answer is shown, and the lesson then asks for a check with new
 * numbers before it counts as understood. A step with no hints keeps the older "go slowly" line.
 */
function onAttemptHelp(s: Session, cur: Extract<LessonStep, { kind: "attempt" }>): StepResult {
  const hints = cur.hints ?? [];
  if (!hints.length) {
    const line = say("session.simpler.attempt");
    return { session: { ...s, line }, effects: [speak(line), speak(cur.prompt), { t: "log", entry: "simpler" }] };
  }
  const used = s.helpUsed ?? 0;
  if (used < hints.length) {
    const line = hints[used];
    return { session: { ...s, helpUsed: used + 1, helped: true, line }, effects: [speak(line), { t: "log", entry: `help:${used + 1}` }] };
  }
  const moved = enter({ ...s, helped: true }, s.stepIndex + 1, [say("session.attempt.ladder_end")]);
  return { session: moved.session, effects: [{ t: "log", entry: "help:worked" }, ...moved.effects] };
}

/** "Explain simpler" or "I am still stuck" outside the explore step: say the step again, more gently. Nothing is graded and no choice goes away. */
function onSimpler(s: Session, cur: LessonStep): StepResult {
  switch (cur.kind) {
    case "predict":
    case "test": {
      const line = say("session.simpler.choose");
      return { session: { ...s, line }, effects: [speak(line), speak(cur.prompt), { t: "log", entry: "simpler" }] };
    }
    case "attempt":
      return onAttemptHelp(s, cur);
    case "reveal": {
      // say it again: a short lead-in (so the reply shows on screen), then the beat being shown, and the wait for the next one carries on
      const lead = say("session.simpler.reveal");
      const beat = cur.beats[Math.min(Math.max(s.beatIndex, 0), cur.beats.length - 1)];
      const effects: Effect[] = [speak(lead), ...(beat ? [speak(beat.say)] : []), { t: "log", entry: "simpler" }];
      if (s.beatIndex >= 0 && s.beatIndex < cur.beats.length && beat) effects.push({ t: "wait", ms: beat.holdMs ?? HOLD_DEFAULT_MS, then: { t: "beat_done" } });
      return { session: { ...s, line: lead }, effects };
    }
    case "explore": {
      if (s.hintsUsed < MAX_HINTS) return onHint(s, cur);
      if (!s.videoOffered) return onStuck(s);
      const line = say("session.simpler.explore"); // every hint is used and the video was offered: still answer, and point at the picture
      return { session: { ...s, line }, effects: [speak(line), { t: "log", entry: "simpler" }] };
    }
    case "recap":
      return ignore(s);
  }
}

/** The reducer. Events that do not belong to the current phase are ignored and change nothing. */
export function step(session: Session, event: SessionEvent, diagnose: DiagnoseFn): StepResult {
  const cur = currentStep(session);
  if (!cur || session.phase === "done") return ignore(session);
  switch (event.t) {
    case "choose": {
      if (cur.kind !== "predict" && cur.kind !== "test") return ignore(session);
      const valid = cur.kind === "predict" ? [...cur.choices, ...(cur.nothingChoice ? [cur.nothingChoice] : [])] : cur.choices;
      if (!valid.some((c) => c.id === event.id)) return ignore(session);
      return afterChoice(session, cur, event.id, diagnose);
    }
    case "attempt":
      if (cur.kind !== "attempt" || !Number.isFinite(event.value)) return ignore(session);
      return onAttempt(session, cur, event.value, diagnose);
    case "attempt_unreadable": {
      if (cur.kind !== "attempt") return ignore(session);
      const line = say("session.attempt.unreadable");
      return { session: { ...session, line }, effects: [speak(line)] };
    }
    case "beat_done": {
      if (cur.kind !== "reveal" || session.beatIndex >= cur.beats.length) return ignore(session);
      if (session.beatIndex + 1 < cur.beats.length) return showBeat(session, session.beatIndex + 1);
      return { session: finishReveal(session, cur), effects: [] };
    }
    case "next": {
      if (cur.kind === "reveal") {
        if (session.beatIndex < cur.beats.length) return { session: finishReveal(session, cur), effects: [] };
        return enter(session, session.stepIndex + 1);
      }
      if (cur.kind === "explore" && session.won) return enter(session, session.stepIndex + 1);
      if (cur.kind === "recap") return enter(session, session.stepIndex + 1);
      return ignore(session);
    }
    case "finish": {
      if (cur.kind === "recap" || (cur.kind === "explore" && session.won)) return enter(session, session.stepIndex + 1);
      return ignore(session);
    }
    case "drag":
      return cur.kind === "explore" ? onDrag(session, cur, event.param, event.value) : ignore(session);
    case "hint":
      return cur.kind === "explore" ? onHint(session, cur) : cur.kind === "attempt" ? onAttemptHelp(session, cur) : ignore(session);
    case "stuck":
      return cur.kind === "explore" ? onStuck(session) : cur.kind === "attempt" ? onAttemptHelp(session, cur) : ignore(session);
    case "simpler":
      return onSimpler(session, cur);
    case "start":
      return ignore(session);
  }
}

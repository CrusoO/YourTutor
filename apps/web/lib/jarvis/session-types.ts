import type { BeatChip, Diagnosis, FigureState, Lesson, LessonStep, Say } from "./types";

/**
 * The lesson runner is a pure reducer: `step(session, event)` returns the next session plus effects. The screen only
 * renders the session and carries out the effects (speak, wait, remember). No timers, storage or randomness in the reducer.
 */

export type SessionEvent =
  | { t: "start" }
  | { t: "choose"; id: string } // a Choice.id from a predict/test step, or a tapped zone id
  | { t: "attempt"; value: number } // SI value typed for an attempt step (already scaled)
  | { t: "attempt_unreadable" } // the typed answer was not a number: ask again, no diagnosis
  | { t: "beat_done" } // the wait for the current reveal beat finished
  | { t: "next" } // the "Now you try" / "Continue" button
  | { t: "drag"; param: string; value: number }
  | { t: "hint" }
  | { t: "stuck" }
  | { t: "simpler" } // "explain simpler" / "I am still stuck" outside the explore step: say it again, more gently, and keep every choice
  | { t: "finish" };

export interface SessionAction {
  id: string;
  label: Say;
  kind: "choice" | "primary" | "secondary";
  event: SessionEvent;
}

export type Effect =
  | { t: "speak"; say: Say }
  | { t: "wait"; ms: number; then: SessionEvent } // the screen starts a timer, then dispatches `then`
  | { t: "learn"; diagnosis: Diagnosis; stepId: string; hintsUsed: number } // the screen updates the learner store once
  | { t: "log"; entry: string }; // plain id-style line for the learner's activity list, never free text

export type Phase = "predict" | "test" | "attempt" | "reveal" | "explore" | "recap" | "done";

export interface Session {
  lesson: Lesson;
  stepIndex: number;
  phase: Phase;
  line: Say | null; // what Brownie says now
  chips: BeatChip[];
  actions: SessionAction[];
  figureState: FigureState; // current params and the cues turned on so far
  tapZones: boolean; // zones on the figure act as the choices
  beatIndex: number; // reveal progress
  hintsUsed: number; // in the current explore step (and wrong tries in an attempt step)
  helpUsed?: number; // hint rungs shown in the current attempt step
  helped?: boolean; // a hint or a worked answer was used somewhere in this lesson, so the lesson is not "understood" until a check with new numbers is passed
  band: { from: number; to: number } | null; // third hint: the zone to try
  won: boolean;
  wrongOnPredict: boolean; // a wrong prediction leads to a test step
  videoOffered: boolean; // "I am stuck": a fix video is offered
  attemptSpec: { unit: string; displayUnit: string; scale: number } | null;
  mistakes: string[]; // misconception ids seen in this lesson
  /** Set when the lesson started from a note kept on the device (a misconception id): the confront step for it is shown first, and the lesson is not "understood" until a check with new numbers. */
  seeded?: string;
  /** Set when the lesson ends: true only when the learner got through without a wrong turn. False asks for a new-numbers check before it counts as understood. */
  understood?: boolean;
}

export interface StepResult {
  session: Session;
  effects: Effect[];
}

export type { LessonStep };

import type { ScopeFn } from "@/lib/jarvis/scope";
import type { FigureSpec, FigureState, FigureView, LearnerState, Lesson, ParsedProblem, Route, Say } from "../types";
import type { Session, SessionEvent, StepResult } from "../session-types";
import type { AnswerFn, ReportFn } from "../answer-types";
import type { AskFn } from "../ask-types";
import type { ConverseFn } from "../converse";
import type { DrawFn } from "../draw";
import type { Capture, LocalAsr } from "./local-listen";
import type { NarrationClips } from "./narration";
import type { NeuralVoice } from "./neural";
import type { Diagnose } from "./runner";
import type { ScreenFn } from "./screen";

/** What the router is given. `screen` is the safety check; `prefer` carries a tapped choice id when the first read was ambiguous. */
export interface RouterCtx {
  screen: ScreenFn;
  prefer?: string;
  scope?: ScopeFn;
}

/**
 * Everything the screen needs from the other modules, injected so tests can use fakes and the real wiring lives in
 * one place (components/jarvis/defaultDeps.ts).
 */
/** "Help improve Brownie": absent unless the deployment turned it on. Only a signed-in adult is ever offered the choice. */
export interface ImproveDeps {
  status(): Promise<{ available: boolean; on: boolean }>;
  set(on: boolean): Promise<{ available: boolean; on: boolean }>;
  /** Fire and forget; a failure is ignored. Called only after the adult turned it on. */
  send(event: import("../improve").ImproveEvent): void;
}

export interface JarvisDeps {
  route(text: string, ctx: RouterCtx): Route | Promise<Route>;
  complete(problem: ParsedProblem, key: string, valueSi: number): ParsedProblem;
  readBack(problem: ParsedProblem): Say;
  buildLesson(problem: ParsedProblem): Lesson;
  diagnose: Diagnose;
  startSession(lesson: Lesson, seed?: string): StepResult;
  /** Absent: no "Help improve Brownie" choice is shown and nothing is sent. */
  improve?: ImproveDeps;
  step(session: Session, event: SessionEvent, diagnose: (stepId: string, answer: string | number) => import("../types").Diagnosis): StepResult;
  renderFigure(spec: FigureSpec, state: FigureState): FigureView;
  learner: {
    load(): LearnerState;
    apply(state: LearnerState, effect: Extract<import("../session-types").Effect, { t: "learn" }>): LearnerState;
    save(state: LearnerState): void;
    reset(): LearnerState;
  };
  loadScreen(): Promise<ScreenFn>;
  /** Tells the server, with no words, that a worrying message was typed, so an adult can hear (a guardian, unless it was abuse). Fire and forget. Absent: nothing is sent. */
  signalDistress?(category: "abuse" | "other"): void;
  /** The learner's class words, so the tutor can tell "not in your books" from "not understood". Absent for guests. */
  loadScope?(): Promise<ScopeFn | undefined>;
  /** A checked practice problem like this one with new numbers (n = 0, 1, 2 ...), or null when there is none. Absent: no practice button. */
  practice?(problem: ParsedProblem, n: number): ParsedProblem | null;
  /** Idea questions, answered by Brownie's model. Only ever called after the learner taps "Ask Brownie". Absent: no button is shown. */
  ask?: AskFn;
  /** The answer lane: a question the device cannot answer goes to Brownie's AI with no tap, for a learner who signed up for it (ADR 0006). Absent: the older tap-to-ask flow. */
  answer?: AnswerFn;
  /** "Report a mistake" under a revealed answer: a reason code only. Absent: no button. */
  report?: ReportFn;
  /** A live spoken turn with Brownie's AI, after the learner said yes to the one-time notice. Absent: the older tap-to-ask flow. */
  converse?: ConverseFn;
  /** "Draw it for me": the same idea question drawn as a diagram. Same tap, same notice, same limits. Absent: no button. */
  draw?: DrawFn;
  /** "Tell the team": asks for a topic that is not drawn yet. Carries ONLY the topic id from the coverage list, never anything typed. Only called after the learner taps. Absent: no button. */
  requestTopic?(topicId: string): Promise<boolean>;
  /** The on-device natural voice, not loaded until the learner agrees to the download. Absent: no offer. */
  neural?: NeuralVoice;
  /** Pre-recorded lines (the authored scene sentences). Absent: every line is spoken live. */
  clips?: NarrationClips;
  /** The warm start: Brownie greets by voice, says in a line how to use it, with a Skip button and start cards. Off in tests unless asked. */
  intro?: boolean;
  /** Listening on the device (a small speech model in a worker), for when the browser's own service is missing or unreachable. Absent: no such fallback. */
  local?: LocalAsr;
  /** Where on-device listening reads the microphone from. Tests pass a fake; the real one is the default. */
  capture?: Capture;
}

import { copy } from "../copy";
import type { Diagnosis, Lesson } from "../types";
import type { Effect, Session, SessionEvent, StepResult } from "../session-types";

export type Diagnose = (lesson: Lesson, stepId: string, answer: string | number) => Diagnosis;

export interface RunnerIo {
  speak(text: string): void;
  learn(effect: Extract<Effect, { t: "learn" }>): void;
  log?(entry: string): void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

export interface RunnerOptions {
  lesson: Lesson;
  start: (lesson: Lesson) => StepResult;
  step: (session: Session, event: SessionEvent, diagnose: (stepId: string, answer: string | number) => Diagnosis) => StepResult;
  diagnose: Diagnose;
  io: RunnerIo;
  onChange: (session: Session) => void;
}

/**
 * Glue between the pure session reducer and the screen: carries out the effects (speech, timers, learner updates).
 * A timer always belongs to the newest state, so any new event cancels the ones still waiting.
 */
export class LessonRunner {
  private current: Session;
  private timers: unknown[] = [];
  private disposed = false;

  constructor(private readonly o: RunnerOptions) {
    const first = o.start(o.lesson);
    this.current = first.session;
    this.run(first.effects);
  }

  get session(): Session {
    return this.current;
  }

  dispatch(event: SessionEvent): void {
    if (this.disposed) return;
    this.cancelTimers();
    const result = this.o.step(this.current, event, (stepId, answer) => this.o.diagnose(this.o.lesson, stepId, answer));
    this.current = result.session;
    this.o.onChange(this.current);
    this.run(result.effects);
  }

  dispose(): void {
    this.disposed = true;
    this.cancelTimers();
  }

  private cancelTimers(): void {
    const clear = this.o.io.clearTimer ?? ((id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>));
    for (const id of this.timers) clear(id);
    this.timers = [];
  }

  private run(effects: Effect[]): void {
    const set = this.o.io.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
    for (const e of effects) {
      if (e.t === "speak") this.o.io.speak(copy(e.say));
      else if (e.t === "learn") this.o.io.learn(e);
      else if (e.t === "log") this.o.io.log?.(e.entry);
      else if (e.t === "wait") this.timers.push(set(() => this.dispatch(e.then), e.ms));
    }
  }
}

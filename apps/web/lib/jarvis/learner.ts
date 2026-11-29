import { safeStorage } from "../api";
import { DEFAULT_BKT, posterior } from "../offline/bkt";
import { SKILLS } from "./diagnosis/registry";
import type { Diagnosis, LearnerState, Say, SkillId } from "./types";

/**
 * What the device remembers about the learner: one number per skill and a count per mistake. No text, no audio,
 * nothing typed. Reducers are pure; load/save are guarded because storage can be blocked, full or corrupt.
 */

export const LEARNER_KEY = "yt_jarvis_learner";
export const LEVEL_SHAKY = 0.5;
export const LEVEL_STRONG = 0.85;

export type Level = "new" | "shaky" | "getting_there" | "strong";
export interface SummaryRow {
  skill: SkillId;
  level: Level;
  say: Say;
}

export function emptyLearner(): LearnerState {
  return { v: 1, skills: {}, mistakes: {}, lessons: 0 };
}

/**
 * One BKT update for one graded step. A right answer that needed two or more hints is treated as not-mastered evidence.
 * A diagnosis that names a misconception adds one to its count.
 */
export function applyLearn(state: LearnerState, diagnosis: Diagnosis, hintsUsed: number): LearnerState {
  const prev = state.skills[diagnosis.skill] ?? { p: DEFAULT_BKT.p_init, n: 0 };
  const evidence = diagnosis.correct && !(hintsUsed >= 2);
  const skills = { ...state.skills, [diagnosis.skill]: { p: posterior(prev.p, evidence, DEFAULT_BKT), n: prev.n + 1 } };
  const mistakes = diagnosis.misconception
    ? { ...state.mistakes, [diagnosis.misconception]: (state.mistakes[diagnosis.misconception] ?? 0) + 1 }
    : state.mistakes;
  return { ...state, skills, mistakes };
}

/** Count one finished lesson. */
export function finishLesson(state: LearnerState): LearnerState {
  return { ...state, lessons: state.lessons + 1 };
}

export function levelOf(entry: { p: number; n: number }): Level {
  if (entry.n <= 0) return "new";
  if (entry.p < LEVEL_SHAKY) return "shaky";
  return entry.p < LEVEL_STRONG ? "getting_there" : "strong";
}

/** One row per skill the learner has met, in a stable order. */
export function summary(state: LearnerState): SummaryRow[] {
  return Object.keys(state.skills)
    .sort()
    .map((skill) => ({ skill, level: levelOf(state.skills[skill]), say: SKILLS[skill] ?? { key: "session.skill_unknown" } }));
}

/** The skill to start the next lesson with: the weakest one that is not yet strong; null when there is nothing to say. */
export function nextFocus(state: LearnerState): SummaryRow | null {
  let best: SummaryRow | null = null;
  let bestP = Infinity;
  for (const row of summary(state)) {
    if (row.level === "strong" || row.level === "new") continue;
    const p = state.skills[row.skill].p;
    if (p < bestP) {
      best = row;
      bestP = p;
    }
  }
  return best;
}

function valid(raw: unknown): LearnerState | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.v !== 1 || !o.skills || typeof o.skills !== "object" || !o.mistakes || typeof o.mistakes !== "object") return null;
  const skills: LearnerState["skills"] = {};
  for (const [k, e] of Object.entries(o.skills as Record<string, unknown>)) {
    const x = e as { p?: unknown; n?: unknown } | null;
    if (!x || typeof x.p !== "number" || typeof x.n !== "number" || !Number.isFinite(x.p) || !Number.isFinite(x.n)) return null;
    skills[k] = { p: Math.min(1, Math.max(0, x.p)), n: Math.max(0, Math.floor(x.n)) };
  }
  const mistakes: LearnerState["mistakes"] = {};
  for (const [k, c] of Object.entries(o.mistakes as Record<string, unknown>)) {
    if (typeof c !== "number" || !Number.isFinite(c)) return null;
    mistakes[k] = Math.max(0, Math.floor(c));
  }
  const lessons = typeof o.lessons === "number" && Number.isFinite(o.lessons) ? Math.max(0, Math.floor(o.lessons)) : 0;
  return { v: 1, skills, mistakes, lessons };
}

// when storage is blocked or throws, the learner lives in memory for this page only
let memory: LearnerState | null = null;

export function loadLearner(): LearnerState {
  try {
    const raw = safeStorage()?.getItem(LEARNER_KEY);
    if (raw) {
      const parsed = valid(JSON.parse(raw));
      if (parsed) {
        memory = parsed;
        return parsed;
      }
      return emptyLearner(); // corrupt or an unknown version: start fresh, do not crash
    }
  } catch {
    /* storage or JSON failed: fall back to memory */
  }
  return memory ?? emptyLearner();
}

export function saveLearner(state: LearnerState): void {
  memory = state;
  try {
    safeStorage()?.setItem(LEARNER_KEY, JSON.stringify(state));
  } catch {
    /* storage is optional */
  }
}

/** Forget everything on this device. Returns the empty state so a screen can adopt it at once. */
export function resetLearner(): LearnerState {
  memory = null;
  try {
    safeStorage()?.removeItem(LEARNER_KEY);
  } catch {
    /* storage is optional */
  }
  return emptyLearner();
}

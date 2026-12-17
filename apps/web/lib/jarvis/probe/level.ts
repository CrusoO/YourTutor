import { LEVEL_QUESTIONS, READY_PRACTICE, type LevelQuestion, type Rung } from "./level-eq";

/**
 * The staircase for the "where do I start" check. It starts in the middle, goes up after a right answer and down after a wrong one,
 * and stops as soon as the edge of what the learner can do is known: at most three questions. Pure functions, no model.
 */
export interface Attempt {
  rung: Rung;
  optionId: string;
}

const questionAt = (rung: Rung): LevelQuestion => LEVEL_QUESTIONS.find((q) => q.rung === rung)!;
export const gapOfAttempt = (a: Attempt): string | undefined => questionAt(a.rung).options.find((o) => o.id === a.optionId)?.gap;
export const isRight = (a: Attempt) => !gapOfAttempt(a);

/** The highest step answered right (0 when none) and the lowest answered wrong (5 when none). */
function edges(history: Attempt[]) {
  let up = 0;
  let down = 5;
  for (const a of history) {
    if (isRight(a)) up = Math.max(up, a.rung);
    else down = Math.min(down, a.rung);
  }
  return { up, down };
}

/** The next step to ask, or null when the edge is known. */
export function nextRung(history: Attempt[]): Rung | null {
  if (!history.length) return 2;
  const { up, down } = edges(history);
  if (up >= 4 || down <= 1 || down === up + 1) return null;
  const last = history[history.length - 1];
  const next = isRight(last) ? up + 1 : down - 1;
  return Math.min(4, Math.max(1, next)) as Rung;
}

/** Where to teach from: the first step not yet shown to be solid (5 means all four were right). */
export const startRung = (history: Attempt[]): 1 | 2 | 3 | 4 | 5 => (edges(history).up + 1) as 1 | 2 | 3 | 4 | 5;

/** The slips found, in the order met, without repeats. */
export function levelGaps(history: Attempt[]): string[] {
  const out: string[] = [];
  for (const a of history) {
    const g = gapOfAttempt(a);
    if (g && !out.includes(g)) out.push(g);
  }
  return out;
}

/** The problem to send to the tutor for where the learner should start. */
export const practiceFor = (history: Attempt[]): string => {
  const s = startRung(history);
  return s === 5 ? READY_PRACTICE : questionAt(s as Rung).practice;
};
export const levelQuestion = questionAt;

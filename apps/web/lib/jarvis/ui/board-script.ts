import type { Phase } from "../session-types";
import type { Say, Solution } from "../types";

/**
 * What Brownie writes on the whiteboard for a worked problem. It is the lesson's own verified solution (the same steps as "Show me in
 * words"), so the board never shows anything the checks did not pass, and no model writes any of it. The Director decides how much of it
 * is on the board at each point of the lesson.
 */
export interface BoardLine {
  text: string;
  math?: string;
}
export interface BoardScript {
  lines: BoardLine[];
  answers: string[];
}

export function boardScript(solution: Solution, say: (s: Say) => string): BoardScript {
  return {
    lines: solution.steps.map((s) => ({ text: say(s.say), ...(s.math ? { math: s.math } : {}) })),
    answers: solution.answers.map((a) => a.shown),
  };
}

/**
 * How much of the solution is on the board for a point in the lesson. Nothing while the learner is still guessing or trying (the board
 * must not give the answer away); one more line for each beat of the explanation as it is told; everything, with the answer, when the lesson
 * wraps up. The screen keeps the most that was shown, so lines never disappear when the lesson moves on to the next step.
 */
export function boardProgress(phase: Phase, beatIndex: number, total: number, won: boolean): { lines: number; answer: boolean } {
  switch (phase) {
    case "reveal":
      return { lines: Math.min(total, Math.max(0, beatIndex) + 1), answer: false };
    case "recap":
    case "done":
      return { lines: total, answer: true };
    default:
      return { lines: 0, answer: won };
  }
}

import type { Phase } from "../session-types";

/**
 * The lesson phases in which the learner has to do something (guess, answer, drag). The line Brownie says there is a question or an
 * instruction, so it is shown whole at once: a half-shown question cannot be answered. Explanations (reveal, recap) still appear
 * in step with the voice.
 */
export function isAskingPhase(phase: Phase): boolean {
  return phase === "predict" || phase === "test" || phase === "attempt" || phase === "explore";
}

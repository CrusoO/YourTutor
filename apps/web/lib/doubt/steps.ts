import { RULE_COPY } from "./copy.en";
import type { Solution, Step } from "./types";

/** One step as a sentence of authored copy plus the state it reaches. */
/** A check step already says what the check found ("Both sides come to the same number."), so showing its `after` as well said it twice. */
const SAYS_ITS_OWN_RESULT: ReadonlySet<Step["rule"]> = new Set(["substitute_check"]);

export function renderStep(step: Step): string {
  const words = RULE_COPY[step.rule]({ ...step.args });
  if (SAYS_ITS_OWN_RESULT.has(step.rule)) return words;
  return step.after && step.after !== step.before ? `${words} ${step.after}` : words;
}

/** Only the move, without the state it reaches: for a hint that must not give the result away. */
export function renderMove(step: Step): string {
  return RULE_COPY[step.rule]({ ...step.args });
}

export function renderSteps(steps: readonly Step[]): string[] {
  return steps.map(renderStep);
}

/** The state after step `n` (zero based), or null. Used for the level 3 lead-in. */
export function stateAfter(steps: readonly Step[], n: number): string | null {
  const s = steps[n];
  return s && s.after ? s.after : null;
}

export function describeAnswer(sol: Solution, letters: string): string {
  const a = sol.answer;
  const [x, y] = [letters[0] ?? "x", letters[1] ?? "y"];
  switch (a.kind) {
    case "values":
      return sol.exact.length === 1 && letters === "" ? a.values[0] : a.values.map((v) => `${letters || "x"} = ${v}`).join(" or ");
    case "surd":
      return [...a.values, ...a.surds].map((v) => `${letters || "x"} = ${v}`).join(" or ");
    case "expr":
      return a.value;
    case "pair":
      return `${x} = ${a.x}, ${y} = ${a.y}`;
    default:
      return "";
  }
}

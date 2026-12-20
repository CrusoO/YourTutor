import { copy, copyTables } from "../copy";
import { FAMILIES } from "../families";
import { EQ_GAPS, LEVEL_QUESTIONS } from "../probe/level-eq";
import type { Family, Say } from "../types";

/**
 * The words a learner meets in one teaching unit, collected in one place, so that a teacher can review exactly these lines and the app
 * can tell later whether any of them has changed. A teacher's sign-off is for one stamp (a fingerprint of every line); change a line and
 * the stamp changes, and the sign-off no longer applies. Nothing here is typed by a person at run time: it is all authored wording.
 */
export const UNIT_ID = "linear-equations";

/** One line of the unit. `review` lines get an OK / change box on the teacher's sheet; the others are shown for context. */
export interface UnitLine {
  group: string;
  label: string;
  text: string;
  review: boolean;
}

export const SAMPLE_EQUATIONS = ["Solve x + 9 = 23", "Solve 3x + 5 = 26", "Solve 5x - 7 = 18", "Solve 4x + 3 = 2x + 11", "Solve 2(3x - 1) = 10"];

/** The fixed lines around an equation lesson: the help ladder, the confidence tap, the new-numbers check and the level check. */
export const FIXED_KEYS = [
  "equation.hint.first",
  "equation.hint.near",
  "ui.stuck.button",
  "ui.stuck.show",
  "session.attempt.ladder_end",
  "session.simpler.attempt",
  "ui.sure.label",
  "ui.sure.guess",
  "ui.sure.fair",
  "ui.sure.very",
  "ui.sure.wrong_very",
  "ui.sure.right_guess",
  "session.done",
  "session.done.check",
  "ui.check.go",
  "ui.check.intro",
  "ui.check.passed",
  "ui.check.again",
  "ui.check.revisit",
  "ui.level.intro",
  "ui.level.wrong",
  "ui.level.start.1",
  "ui.level.start.2",
  "ui.level.start.3",
  "ui.level.start.4",
  "ui.level.start.5",
];

const GROUP_SLIPS = "A. The five common slips";
const GROUP_LEVEL = "B. The where-do-I-start check";
const GROUP_WORKED = "C. Worked examples, in the order Brownie says them";
const GROUP_FIXED = "D. The fixed lines around a lesson";

export function unitLines(): UnitLine[] {
  const table = copyTables();
  const lines: UnitLine[] = [];
  const add = (group: string, label: string, text: string, review = true) => lines.push({ group, label, text, review });
  const say = (s: Say) => copy(s);

  for (const g of Object.values(EQ_GAPS)) {
    add(GROUP_SLIPS, `gap.${g.id}.name`, g.name, false);
    add(GROUP_SLIPS, `gap.${g.id}.fix`, g.fix);
  }

  for (const q of LEVEL_QUESTIONS) {
    add(GROUP_LEVEL, `q.${q.id}.ask`, q.ask, false);
    for (const o of q.options) add(GROUP_LEVEL, `q.${q.id}.opt.${o.id}`, `${o.text}|${(o as { gap?: string }).gap ?? "RIGHT"}`);
    add(GROUP_LEVEL, `q.${q.id}.right`, q.right);
    add(GROUP_LEVEL, `q.${q.twin.id}.ask`, q.twin.ask, false);
    for (const o of q.twin.options) add(GROUP_LEVEL, `q.${q.twin.id}.opt.${o.id}`, `${o.text}|${(o as { gap?: string }).gap ?? "RIGHT"}`);
    add(GROUP_LEVEL, `q.${q.twin.id}.right`, q.twin.right);
  }

  const equation = (FAMILIES as Family[]).find((f) => f.id === "equation");
  if (!equation) throw new Error("the equation family is missing");
  for (const text of SAMPLE_EQUATIONS) {
    const problem = equation.match(text);
    if (!problem) throw new Error(`the equation family does not read "${text}"`);
    const lesson = equation.lesson(problem);
    add(GROUP_WORKED, `${text}.checked`, lesson.solution.verified ? "answer checked by exact calculation" : "NOT CHECKED", false);
    for (const step of lesson.steps) {
      if (step.kind === "attempt") {
        add(GROUP_WORKED, `${text}.attempt`, say(step.prompt));
        (step.hints ?? []).forEach((h, i) => add(GROUP_WORKED, `${text}.hint${i + 1}`, say(h)));
      } else if (step.kind === "reveal") {
        step.beats.forEach((b, i) => add(GROUP_WORKED, `${text}.beat${i + 1}`, say(b.say)));
      } else if (step.kind === "recap") {
        add(GROUP_WORKED, `${text}.recap`, say(step.say));
      }
    }
  }

  for (const key of FIXED_KEYS) {
    const text = table[key];
    if (text === undefined) throw new Error(`the copy key ${key} is missing`);
    add(GROUP_FIXED, `fixed.${key}`, text);
  }
  return lines;
}

/** Whether a unit's lesson is the one a teacher reviewed: only the single-letter linear equation, not systems, quadratics or sums. */
export function unitOf(lesson: { family: string; problem: { extra?: Record<string, string | number> } }): string | null {
  return lesson.family === "equation" && lesson.problem.extra?.kind === "linear_equation" ? UNIT_ID : null;
}

/** The SHA-256 of every line, in order, as hex. Null where the browser has no crypto (an insecure page): the caller then shows no sign-off. */
export async function fingerprint(lines: readonly UnitLine[]): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  const text = lines.map((l) => `${l.label}\u0001${l.text}`).join("\u0002");
  const digest = await subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The short form a teacher sees on the sheet and a sign-off records. */
export const STAMP_LENGTH = 16;
export const stampOf = (hex: string): string => hex.slice(0, STAMP_LENGTH);

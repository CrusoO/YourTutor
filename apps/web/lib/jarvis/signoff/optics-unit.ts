import { copy, copyTables } from "../copy";
import { OPTICS_MISCONCEPTIONS, OPTICS_SKILLS } from "../diagnosis/optics";
import { lensFamily } from "../families/lens";
import { mirrorFamily } from "../families/mirror";
import { ZONE_IDS, RAY_CHOICES } from "../optics/regions";
import type { Family, Say } from "../types";
import type { UnitLine } from "./unit";

/**
 * The words a learner meets in the mirrors-and-lenses unit (concave and convex mirrors, convex and concave lenses), collected the same way
 * as the equations unit, so a physics teacher can review exactly these lines and the app can tell later whether any changed. The lesson
 * lines come from building real lessons for the sample problems below, so the sheet cannot drift from what Brownie says.
 * Status: draft. Nobody has reviewed these yet, and no sign-off is recorded for this unit.
 */
export const OPTICS_UNIT_ID = "mirrors-and-lenses";

/** One problem of each shape: every device, the object inside F, at F, between F and 2F or C, and beyond; and the two "find" problems. */
export const OPTICS_SAMPLES: ReadonlyArray<{ family: Family; text: string }> = [
  { family: mirrorFamily, text: "A candle is placed 30 cm in front of a concave mirror of focal length 10 cm." },
  { family: mirrorFamily, text: "concave mirror f = 10 cm, u = 15 cm" },
  { family: mirrorFamily, text: "concave mirror f = 10 cm, u = 5 cm" },
  { family: mirrorFamily, text: "concave mirror f = 10 cm, u = 10 cm" },
  { family: mirrorFamily, text: "convex mirror f = 10 cm, u = 30 cm" },
  { family: mirrorFamily, text: "convex mirror f = 10 cm, u = 3 cm" },
  { family: lensFamily, text: "convex lens f = 10 cm, u = 30 cm" },
  { family: lensFamily, text: "convex lens f = 10 cm, u = 15 cm" },
  { family: lensFamily, text: "convex lens f = 10 cm, u = 5 cm" },
  { family: lensFamily, text: "convex lens f = 10 cm, u = 10 cm" },
  { family: lensFamily, text: "concave lens f = 10 cm, u = 30 cm" },
  { family: lensFamily, text: "concave lens f = 10 cm, u = 2 cm" },
  { family: mirrorFamily, text: "An object is 30 cm from a concave mirror and a real image forms at v = 15 cm. Find the focal length." },
  { family: lensFamily, text: "A convex lens of focal length 10 cm forms an image at v = 40 cm. Find the object distance." },
];

/** The fixed lines around an optics lesson: the help ladder, the confidence tap, the new-numbers check, and the reducer's replies. */
export const OPTICS_FIXED_KEYS = [
  "session.predict.right",
  "session.predict.wrong",
  "session.test.right",
  "session.test.wrong",
  "session.attempt.right",
  "session.attempt.wrong",
  "session.attempt.unreadable",
  "session.attempt.ladder_end",
  "session.attempt.show",
  "session.hint",
  "session.stuck_btn",
  "session.stuck",
  "session.next",
  "session.continue",
  "session.finish",
  "session.done",
  "session.done.check",
  "session.simpler.choose",
  "session.simpler.attempt",
  "session.simpler.reveal",
  "session.simpler.explore",
  "ui.sure.label",
  "ui.sure.guess",
  "ui.sure.fair",
  "ui.sure.very",
  "ui.sure.wrong_very",
  "ui.sure.right_guess",
  "ui.check.go",
  "ui.check.intro",
  "ui.check.passed",
  "ui.check.again",
  "ui.check.revisit",
];

/** Words on the drawing itself: its notes, its readout labels, its point names. */
export const OPTICS_FIGURE_KEYS = [
  "optics.pt.P",
  "optics.pt.F",
  "optics.pt.C",
  "optics.pt.O",
  "optics.pt.2F",
  "optics.band.try",
  "optics.note.no_image",
  "optics.note.offscreen",
  "optics.note.clamped",
  "optics.read.u",
  "optics.read.v",
  "optics.read.m",
  "optics.read.nature",
  "optics.val.dist",
  "optics.val.none",
  "optics.val.times",
  "optics.val.v.mirror.real",
  "optics.val.v.mirror.virtual",
  "optics.val.v.lens.real",
  "optics.val.v.lens.virtual",
  "optics.nature.none",
  "optics.drag.object",
];

const G_MIS = "A. The mistakes Brownie recognises, and what it says to each";
const G_CHOICES = "B. The choices a learner taps (where the image forms, where the ray goes)";
const G_LESSON = "C. The lessons, in the order Brownie says them (one sample problem of each kind)";
const G_FIGURE = "D. Words on the drawing";
const G_FIXED = "E. The fixed lines around a lesson";
const G_SKILL = "F. The names of the skills";

/** Every Say inside a value, in the order the lesson would use it. */
function says(x: unknown, out: Say[] = []): Say[] {
  if (Array.isArray(x)) {
    for (const e of x) says(e, out);
  } else if (x && typeof x === "object") {
    const o = x as Record<string, unknown>;
    if (typeof o.key === "string" && ("params" in o || Object.keys(o).length === 1)) out.push(o as unknown as Say);
    else for (const v of Object.values(o)) says(v, out);
    if (typeof o.key === "string" && "params" in o) return out;
  }
  return out;
}

export function opticsUnitLines(tbl?: Record<string, string>): UnitLine[] {
  // `tbl` is another language's table of the same keys; the lines (and their order and review boxes) are always those of the English.
  const table = tbl ?? copyTables();
  const lines: UnitLine[] = [];
  const reviewed = new Set<string>(); // a wording is boxed for review once; later uses of it (other numbers) are shown for context
  const seen = new Set<string>();
  const add = (group: string, label: string, text: string, review = true) => lines.push({ group, label, text, review });
  const need = (key: string): string => {
    const t = table[key];
    if (t === undefined) throw new Error(`the copy key ${key} is missing`);
    return t;
  };

  for (const [id, m] of Object.entries(OPTICS_MISCONCEPTIONS)) add(G_MIS, `mis.${id}`, copy(m.say, tbl));

  // each device lists its own choices; a wording already boxed on another device is shown for context only
  const choice = (kind: "zone" | "ray", variant: string, id: string) => {
    const key = `optics.${kind}.${id}`;
    add(G_CHOICES, `${kind}.${variant}.${id}`, need(key), !reviewed.has(key));
    reviewed.add(key);
  };
  for (const [variant, ids] of Object.entries(ZONE_IDS)) for (const id of ids) choice("zone", variant, id);
  for (const [variant, ids] of Object.entries(RAY_CHOICES)) for (const id of ids) choice("ray", variant, id);
  add(G_CHOICES, "choice.none", need("optics.choice.none"));

  OPTICS_SAMPLES.forEach(({ family, text }, n) => {
    const problem = family.match(text);
    if (!problem) throw new Error(`the ${family.id} family does not read "${text}"`);
    const lesson = family.lesson(problem);
    const tag = `p${n + 1}`;
    add(G_LESSON, `${tag}.problem`, `Sample problem: ${text}`, false);
    add(G_LESSON, `${tag}.checked`, lesson.solution.verified ? "answer checked by exact calculation" : "NOT CHECKED", false);
    const parts: Array<[string, unknown]> = [
      ["readback", family.readBack(problem)],
      ["notes", problem.notes.map((k) => ({ key: k }))],
      ["title", lesson.title],
      ["steps", lesson.steps],
      ["solution", lesson.solution.steps],
    ];
    let i = 0;
    for (const [part, value] of parts) {
      for (const s of says(value)) {
        const sig = `${s.key}\u0001${copy(s)}`; // told apart by the English, so every language has the same lines
        const words = copy(s, tbl);
        if (seen.has(sig)) continue;
        seen.add(sig);
        i += 1;
        // the one-word chips on the picture are read in context, not boxed one by one
        const first = !reviewed.has(s.key) && !s.key.startsWith("optics.chip.");
        reviewed.add(s.key);
        add(G_LESSON, `${tag}.${part}.${i}.${s.key}`, words, first);
      }
    }
  });

  for (const key of OPTICS_FIGURE_KEYS) add(G_FIGURE, `fig.${key}`, need(key));
  for (const key of OPTICS_FIXED_KEYS) add(G_FIXED, `fixed.${key}`, need(key));
  for (const [id, s] of Object.entries(OPTICS_SKILLS)) add(G_SKILL, `skill.${id}`, copy(s, tbl), true);
  return lines;
}

/** Whether a lesson is one of the mirror or lens lessons a teacher reviewed. */
export function opticsUnitOf(lesson: { family: string }): string | null {
  return lesson.family === "mirror" || lesson.family === "lens" ? OPTICS_UNIT_ID : null;
}

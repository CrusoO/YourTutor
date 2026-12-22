import type { Gap, ProbeQuestion } from "./light10";

/**
 * The two concave-mirror mistakes the lesson's confront step shows (the image drawn "behind the mirror", or "between P and F"), made into
 * notebook gaps so the learner meets the idea again on a later day with new numbers. Same rules as every other note: a gap id and two
 * dates, on this device only, never sent. Our own words, plain code, no model. Status: draft, unreviewed by a science teacher.
 */
export const OPTICS_GAPS: Record<string, Gap> = {
  "mirror-image-behind": {
    id: "mirror-image-behind",
    name: "where a curved mirror puts its image",
    fix: "A concave mirror bends light inwards. For an object beyond the focus, the reflected rays cross in front of the mirror, so the image forms in front. Behind the mirror is where a flat mirror puts its image.",
  },
  "mirror-image-near-pole": {
    id: "mirror-image-near-pole",
    name: "how far out a mirror's image forms",
    fix: "A real image from a concave mirror always forms beyond the focus F, never between the mirror and F. Only an object closer than F gives a picture near the mirror, and then it is a virtual one behind it.",
  },
};

/** The lesson mistake each note comes from (the ids the optics lesson already uses). */
const FROM_MISTAKE: Record<string, string> = {
  "JV.MIRROR.IMAGE_BEHIND": "mirror-image-behind",
  "JV.MIRROR.IMAGE_NEAR_POLE": "mirror-image-near-pole",
};

/** The lesson mistake behind a kept note, or undefined for a note that is not one of these. */
export function opticsMistakeFor(gapId: string): string | undefined {
  return Object.entries(FROM_MISTAKE).find(([, g]) => g === gapId)?.[0];
}

/** The notes to keep after a lesson: one per mistake the lesson saw that has a re-check, each once. */
export function opticsGapsFor(mistakes: string[]): string[] {
  const out: string[] = [];
  for (const m of mistakes) {
    const g = FROM_MISTAKE[m];
    if (g && !out.includes(g)) out.push(g);
  }
  return out;
}

const options = (rightId: string, rightText: string) => [
  { id: "behind", text: "Behind the mirror", gap: "mirror-image-behind" },
  { id: "PF", text: "Between P and F", gap: "mirror-image-near-pole" },
  { id: rightId, text: rightText },
];

/** The question a note is re-checked with: the same idea, a different object distance and focal length. */
export const OPTICS_QUESTION: ProbeQuestion = {
  id: "mirror-image-where",
  ask: "A candle is 30 cm in front of a concave mirror of focal length 10 cm. Where does the image form?",
  options: options("FC", "Between F and C, in front of the mirror"),
  right: "Yes. The rays cross in front of the mirror, beyond F, so the image forms there.",
  twin: {
    id: "mirror-image-where-twin",
    ask: "A candle is 40 cm in front of a concave mirror of focal length 15 cm. Where does the image form?",
    options: options("FC", "Between F and C, in front of the mirror"),
    right: "Yes. With a new object distance the image still forms in front of the mirror, beyond F.",
  },
};

export function opticsTwinFor(gapId: string): ProbeQuestion | null {
  return gapId in OPTICS_GAPS ? (OPTICS_QUESTION.twin ?? null) : null;
}

import type { Gap, ProbeQuestion } from "./light10";

/**
 * A short "where do I start" check for solving linear equations, in four steps of rising difficulty. Each wrong choice is tied to one
 * known slip, so one tap shows where the idea went wrong. The learner is never told a school year: the steps are only numbered here.
 * Our own words and numbers, plain code, no model. Every answer is also checked against the exact equation solver in the tests.
 * Status: draft, unreviewed by a maths teacher.
 */
export type Rung = 1 | 2 | 3 | 4;

export interface LevelQuestion extends ProbeQuestion {
  rung: Rung;
  /** The equation in plain text, so a test can solve it exactly and compare. */
  eq: string;
  /** A problem for this step, sent to the tutor when the learner should start here. */
  practice: string;
  twin: LevelTwin;
}
export interface LevelTwin extends ProbeQuestion {
  eq: string;
}

export const EQ_GAPS: Record<string, Gap> = {
  "eq-wrong-inverse": {
    id: "eq-wrong-inverse",
    name: "undoing a step",
    fix: "To undo adding, take away. To undo taking away, add. To undo multiplying, divide. Whatever was done to x, do the opposite to both sides.",
  },
  "eq-stops-early": {
    id: "eq-stops-early",
    name: "finishing the last step",
    fix: "After you undo the adding or taking away, x is often still stuck inside a multiplication. One more step: divide both sides by the number in front of x.",
  },
  "eq-picks-number": {
    id: "eq-picks-number",
    name: "working out x instead of reading it off",
    fix: "x is not one of the numbers you can see. It is the number that makes both sides equal, so we work it out by undoing the steps one at a time.",
  },
  "eq-sign-not-flipped": {
    id: "eq-sign-not-flipped",
    name: "undoing a term on both sides",
    fix: "To get a term off one side, do the opposite to both sides. If the term is added, take it away from both sides. If it is taken away, add it to both sides. Do it to both sides, so the equation stays balanced.",
  },
  "eq-bracket-partial": {
    id: "eq-bracket-partial",
    name: "multiplying everything inside a bracket",
    fix: "The number outside a bracket multiplies every term inside, not just the first one. 2(3x - 1) is 6x - 2, not 6x - 1.",
  },
};

export const LEVEL_QUESTIONS: LevelQuestion[] = [
  {
    rung: 1,
    id: "eq1",
    eq: "x + 7 = 15",
    ask: "x + 7 = 15. What is x?",
    right: "Yes. To undo adding 7, take 7 away: 15 - 7 = 8.",
    practice: "Solve x + 9 = 23",
    options: [
      { id: "a", text: "8" },
      { id: "b", text: "22", gap: "eq-wrong-inverse" },
      { id: "c", text: "7", gap: "eq-picks-number" },
    ],
    twin: {
      id: "eq1t",
      eq: "n + 9 = 21",
      ask: "n + 9 = 21. What is n?",
      right: "Yes. Take 9 away from both sides: 21 - 9 = 12.",
      options: [
        { id: "a", text: "12" },
        { id: "b", text: "30", gap: "eq-wrong-inverse" },
        { id: "c", text: "9", gap: "eq-picks-number" },
      ],
    },
  },
  {
    rung: 2,
    id: "eq2",
    eq: "2x + 6 = 20",
    ask: "2x + 6 = 20. What is x?",
    right: "Yes. Take 6 away to get 2x = 14, then divide by 2: x = 7.",
    practice: "Solve 3x + 5 = 26",
    options: [
      { id: "a", text: "7" },
      { id: "b", text: "13", gap: "eq-wrong-inverse" },
      { id: "c", text: "14", gap: "eq-stops-early" },
    ],
    twin: {
      id: "eq2t",
      eq: "4x - 2 = 18",
      ask: "4x - 2 = 18. What is x?",
      right: "Yes. Add 2 to both sides to get 4x = 20, then divide by 4: x = 5.",
      options: [
        { id: "a", text: "5" },
        { id: "b", text: "4", gap: "eq-wrong-inverse" },
        { id: "c", text: "20", gap: "eq-stops-early" },
      ],
    },
  },
  {
    rung: 3,
    id: "eq3",
    eq: "5x - 3 = 2x + 9",
    ask: "5x - 3 = 2x + 9. What is x?",
    right: "Yes. Take 2x away from both sides to get 3x - 3 = 9, then add 3 to both sides to get 3x = 12, so x = 4.",
    practice: "Solve 7x - 4 = 3x + 12",
    options: [
      { id: "a", text: "4" },
      { id: "b", text: "2", gap: "eq-sign-not-flipped" },
      { id: "c", text: "12", gap: "eq-stops-early" },
    ],
    twin: {
      id: "eq3t",
      eq: "6x + 2 = 2x + 22",
      ask: "6x + 2 = 2x + 22. What is x?",
      right: "Yes. Take 2x from both sides to get 4x + 2 = 22, then 4x = 20, so x = 5.",
      options: [
        { id: "a", text: "5" },
        { id: "b", text: "6", gap: "eq-sign-not-flipped" },
        { id: "c", text: "20", gap: "eq-stops-early" },
      ],
    },
  },
  {
    rung: 4,
    id: "eq4",
    eq: "2(3x - 1) = 4x + 10",
    ask: "2(3x - 1) = 4x + 10. What is x?",
    right: "Yes. The 2 multiplies both terms: 6x - 2 = 4x + 10, then 2x = 12, so x = 6.",
    practice: "Solve 3(2x - 1) = 5x + 7",
    options: [
      { id: "a", text: "6" },
      { id: "b", text: "11/2", gap: "eq-bracket-partial" },
      { id: "c", text: "4", gap: "eq-sign-not-flipped" },
    ],
    twin: {
      id: "eq4t",
      eq: "4(x - 2) = 2x + 6",
      ask: "4(x - 2) = 2x + 6. What is x?",
      right: "Yes. The 4 multiplies both terms: 4x - 8 = 2x + 6, then 2x = 14, so x = 7.",
      options: [
        { id: "a", text: "7" },
        { id: "b", text: "4", gap: "eq-bracket-partial" },
        { id: "c", text: "-1", gap: "eq-sign-not-flipped" },
      ],
    },
  },
];

/** A problem for the learner who got every step right. */
export const READY_PRACTICE = "Solve 5(x - 2) = 3(x + 4)";

/** The other-setting question for a gap in this check, for the quick check next time. */
export function eqTwinFor(gapId: string): ProbeQuestion | null {
  for (const q of LEVEL_QUESTIONS) {
    if (q.options.some((o) => o.gap === gapId)) return q.twin;
  }
  return null;
}

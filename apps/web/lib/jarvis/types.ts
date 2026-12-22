/**
 * The shared contract for the guided tutor ("Jarvis"). Pure data types only: nothing here touches the network, the
 * browser or storage. Everything a student types is read on the device; nothing in these types is ever sent anywhere.
 *
 * Design rules (see docs/JARVIS.md is NOT created; the decisions live in PLAN.md Decisions rows):
 *  - Code owns every number, every figure and every check. A model may only word things, and it is off by default.
 *  - Text shown to the student is never written in code: it is a `Say` (a copy key plus plain parameters) resolved by
 *    `copy()` from the per-area copy files. No country, board or language constants in code.
 *  - Units are SI in code. Display units come from the quantity, not from a locale.
 */

/** Text to show or speak: a key into the copy tables plus plain parameters (numbers are already formatted strings or numbers). */
export type Say = { key: string; params?: Record<string, string | number> };

export type FamilyId = "mirror" | "lens" | "formula" | "equation" | "scene";

/** Which way the tutor goes with a typed message. */
export type RouteKind =
  | "greeting" // hello, thanks: a short reply, nothing to solve
  | "safety" // distress or blocked content: fixed vetted reply, helplines, no lesson
  | "solve" // a problem a family can read; may still be missing a number
  | "concept" // a "why / what is" question with no solver; honest hand-off
  | "ambiguous" // two families tie or a unit is unclear: ask with tap choices
  | "unsure"; // nothing matched with confidence: say so, offer ways forward

export interface Choice {
  id: string;
  label: Say;
}

/** One number read from the text, with how it was read (shown to the student so they can check it). */
export interface Quantity {
  symbol: string; // "u", "f", "v", "m", "a", "t", ...
  value: number; // in SI base units for the unit below
  unit: string; // canonical SI unit text: "m", "s", "kg", "m/s", "m/s^2", "N", "J", "W", "V", "A", "ohm", "Pa", "K", "kg/m^3", "" for plain numbers
  shown: string; // what the student typed, e.g. "30 cm"
}

export interface Missing {
  key: string; // symbol that is missing, e.g. "u"
  label: Say; // "How far is the candle from the mirror, in cm?"
  unit: string; // SI unit the answer will be read in
  displayUnit: string; // unit the student is asked in, e.g. "cm"
  scale: number; // multiply the typed number by this to get SI (cm -> 0.01)
}

export interface ParsedProblem {
  family: FamilyId;
  topic: string; // "concave_mirror", "convex_lens", "ohms_law", "linear_equation", ...
  givens: Quantity[];
  unknown?: string; // symbol being asked for, when the family has one
  missing: Missing[]; // required values not found yet
  notes: string[]; // how each value was read, plain English for the "how I read it" panel
  confidence: number; // 0..1, from the family's own match
  extra?: Record<string, string | number>; // family-specific facts (formula id, equation text, mirror kind ...)
}

export interface Route {
  kind: RouteKind;
  reason: string; // short code for tests and the activity log: "distress", "no_family", "tie:mirror,lens" ...
  problem?: ParsedProblem;
  choices?: Choice[]; // for "ambiguous"
  say?: Say; // fixed reply for greeting / safety / concept / unsure
  helplineShown?: boolean;
}

/** Skills and mistakes are closed lists owned by the diagnosis registry; ids are plain strings like "JV.OPT.PARALLEL_RAY". */
export type SkillId = string;
export type MisconceptionId = string;

export interface CheckResult {
  id: string; // "substitute_back", "units", "mirror_formula", "range", ...
  ok: boolean;
  detail: string; // plain, for the "Checked by code" list
}

export interface Answer {
  symbol: string;
  value: number; // SI
  unit: string; // SI
  shown: string; // display text with the unit the student expects, e.g. "15 cm" or "x = 3 or x = -2"
}

export interface SolutionStep {
  say: Say;
  math?: string; // plain-text maths for the "Show me in words" list, e.g. "1/v = 1/f - 1/u"
}

export interface Solution {
  answers: Answer[];
  steps: SolutionStep[];
  checks: CheckResult[];
  verified: boolean; // true only when every check passed and a deterministic path produced the answer
  /** Replaces the verified / not-verified line in "Show me in words" (scenes use it to say how far they were checked). */
  note?: Say;
}

/** A cue is a name that makes part of a figure appear (a ray, a label, the image). The lesson turns cues on in order. */
export type Cue = string;

export interface FigureSpec {
  id: string; // dispatches to a figure module: "mirror" | "lens" | "relation" | ...
  params: Record<string, number>; // SI values the figure needs, e.g. { f: 0.1, u: 0.3 }
  data?: Record<string, string | number>; // fixed facts, e.g. { kind: "concave" } or { formula: "ohms_law", out: "V" }
  drag?: DragSpec; // what the student may drag, if anything
}

export interface DragSpec {
  param: string; // which entry of params the handle edits
  min: number;
  max: number;
  step: number;
  label: Say; // announced to screen readers: "Candle position"
}

export interface FigureState {
  params: Record<string, number>; // current values (starts as spec.params, changed by drag)
  cues: Cue[]; // cues turned on so far
}

export type ShapeStyle = "axis" | "mirror" | "lens" | "ray1" | "ray2" | "ray3" | "back" | "object" | "image" | "virtualImage" | "guess" | "point" | "label" | "guide" | "zone" | "bar" | "barAccent" | "handle" | "node" | "nodeAccent" | "nodeText" | "title" | "caption" | "arrow";

/** Shapes a figure module returns. The canvas draws them; it never computes physics. Coordinates are in the viewBox. */
export type Shape =
  | { t: "line"; id: string; x1: number; y1: number; x2: number; y2: number; style: ShapeStyle; cue?: Cue; dashed?: boolean }
  | { t: "poly"; id: string; points: [number, number][]; style: ShapeStyle; cue?: Cue; dashed?: boolean }
  | { t: "path"; id: string; d: string; style: ShapeStyle; cue?: Cue; dashed?: boolean }
  | { t: "circle"; id: string; cx: number; cy: number; r: number; style: ShapeStyle; cue?: Cue }
  | { t: "rect"; id: string; x: number; y: number; w: number; h: number; style: ShapeStyle; cue?: Cue; rx?: number }
  | { t: "text"; id: string; x: number; y: number; text: Say; style: ShapeStyle; anchor?: "start" | "middle" | "end"; cue?: Cue }
  /** A candle-like object: base at (x, y), drawn upward by h (negative h draws it flipped). scaleY lets an image be tall or short. */
  | { t: "object"; id: string; x: number; y: number; h: number; style: ShapeStyle; cue?: Cue; faded?: boolean };

export interface Zone {
  id: string; // matches a Choice.id in a predict step that sets tapZones
  x: number;
  y: number;
  w: number;
  h: number;
  label: Say;
  short?: Say; // a few words for the drawing; label stays the full text for the button name
}

export interface Readout {
  label: Say;
  value: Say; // already-formatted numbers inside params
}

export interface FigureView {
  viewBox: { w: number; h: number };
  alt: Say; // text alternative for the whole figure
  shapes: Shape[];
  zones: Zone[];
  readouts: Readout[]; // shown only once the lesson has revealed the answer cue "readouts"
  note?: Say; // for example "The candle is at F, so no image forms."
  handle?: { x: number; y: number; w: number; h: number }; // drag target in viewBox units
  predicates: Record<string, boolean>; // named facts the lesson tests, e.g. "imageBigger", "imageReal"
}

/** One tap-or-type decision inside a lesson. The same diagnosis function grades every kind. */
export interface Diagnosis {
  correct: boolean;
  misconception?: MisconceptionId; // set only when a library rule matched
  skill: SkillId;
  feedback?: Say; // optional line to say before moving on; never says "wrong" outright
}

export interface BeatChip {
  say: Say;
  rule?: boolean; // the highlighted rule chip
}

export interface RevealBeat {
  say: Say;
  /** Said instead of `say` when this step was started from a note kept on the device, not from a choice made just now. */
  seededSay?: Say;
  cues: Cue[]; // turned on when this beat starts
  chips: BeatChip[];
  holdMs?: number; // how long to wait before the next beat when no audio timing exists (default from text length)
}

export interface ExploreGoal {
  id: string;
  ask: Say;
  hints: [Say, Say, Say]; // three rungs; the third also shows the target band
  win: Say;
  predicate: string; // FigureView.predicates key that must be true to win
  band?: { from: number; to: number }; // range of the dragged param to highlight on rung three, in SI
  skill: SkillId;
}

export type LessonStep =
  | {
      kind: "predict";
      id: string;
      prompt: Say;
      choices: Choice[]; // buttons; if tapZones, the figure zones act as the same choices
      tapZones?: boolean;
      nothingChoice?: Choice; // "It will not form anywhere" style escape
      skill: SkillId;
    }
  | {
      kind: "test";
      id: string;
      prompt: Say; // asked after a wrong prediction
      cues: Cue[]; // shown while asking
      choices: Choice[];
      skill: SkillId;
    }
  | { kind: "attempt"; id: string; prompt: Say; unit: string; displayUnit: string; scale: number; skill: SkillId; hints?: Say[] } // the student types a number; hints go from a nudge to the next move, never the answer
  | {
      kind: "reveal";
      id: string;
      beats: RevealBeat[];
      /** Shown only when the learner made one of these mistakes in this lesson; otherwise the step is skipped and nothing about it is said. */
      onlyFor?: MisconceptionId[];
      /** Cues switched off on entering this step (the wrong picture of a confront step must not stay on during the true one). */
      clear?: Cue[];
    }
  | { kind: "explore"; id: string; goal: ExploreGoal }
  | { kind: "recap"; id: string; say: Say; chips: BeatChip[] };

export interface Lesson {
  id: string;
  family: FamilyId;
  title: Say;
  problem: ParsedProblem;
  solution: Solution;
  figure?: FigureSpec;
  steps: LessonStep[];
  skills: SkillId[];
}

/** What a family must provide. Families are pure: same input, same output. */
export interface Family {
  id: FamilyId;
  /** Read the typed text. Returns null when this family does not recognise the problem. Text never leaves the device. */
  match(text: string): ParsedProblem | null;
  /** Fill one missing value from a follow-up number (already multiplied by Missing.scale). */
  complete(problem: ParsedProblem, key: string, valueSi: number): ParsedProblem;
  /** "I read your problem as ..." */
  readBack(problem: ParsedProblem): Say;
  /** Build the whole guided lesson. Throws if the problem is not complete. */
  lesson(problem: ParsedProblem): Lesson;
  /** Grade one student decision. `answer` is a Choice.id for predict/test steps, or a number in SI for an attempt step. */
  diagnose(lesson: Lesson, stepId: string, answer: string | number): Diagnosis;
}

/** Everything the device remembers about the learner. Skill scores and mistake counts only: no text, no audio. */
export interface LearnerState {
  v: 1;
  skills: Record<SkillId, { p: number; n: number }>; // p is the BKT estimate, n the number of updates
  mistakes: Record<MisconceptionId, number>;
  lessons: number;
}

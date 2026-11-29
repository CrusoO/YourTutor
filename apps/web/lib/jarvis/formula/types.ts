import type { DimKey } from "../parse/dims";

/** SI values keyed by variable symbol. */
export type Vals = Record<string, number>;

export interface Var {
  sym: string; // ASCII id, also what the student sees in the figure: "F", "m", "lambda", "dT"
  concept: string; // key into lexicon CONCEPT_WORDS (names people use for it)
  dim: DimKey;
  aliases?: string[]; // other ways to write the symbol
  default?: number; // a constant that is assumed when the student does not give it (g, h, R)
  rank?: number; // order among variables of the same dimension (first speed is the starting one)
  delta?: boolean; // a temperature difference: Celsius and kelvin steps are the same size, no offset
  sign?: "pos" | "nonneg"; // physical range of the value
  zeroWhen?: "start" | "end"; // "from rest" makes it zero
  pct?: boolean; // a percentage, stored as a fraction (20% is 0.2)
  asCount?: number; // a time reading counts as this many units (years for a rate per year): value = seconds * asCount
  show?: { unit: string; scale: number }; // the unit the student is asked in when it is not the SI one
}

export interface Formula {
  id: string;
  eq: string; // display text, plain characters
  vars: Var[];
  /** For every variable: its expression text (symbols only) and the function that computes it from the others. */
  solve: Record<string, [string, (x: Vals) => number]>;
  /** Each term of the equation as exponents of the variables; every term must have the same dimension. */
  terms: Record<string, number>[];
  forward: string; // the variable on the left of the equation, used for the substitute-back check
  cues?: string[]; // words that must appear for a formula made only of plain numbers
}

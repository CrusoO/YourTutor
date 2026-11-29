import { MISCONCEPTIONS } from "../diagnosis/registry";
import { close } from "../parse/format";
import type { Diagnosis } from "../types";

/** One wrong answer a student is likely to give, and what it means. Built by the family from the problem. */
export interface Alternate {
  id: string; // a JV.GEN.* misconception id
  value: number;
}

const SLIP_FACTORS = [3.6, 60, 3600, 24, 1000, 100, 10];

/** Is the ratio a power of ten, or a common unit factor (3.6, 60, 3600, 24), in either direction? */
export function isUnitFactor(attempt: number, correct: number): boolean {
  if (!Number.isFinite(attempt) || !Number.isFinite(correct) || attempt === 0 || correct === 0) return false;
  if (Math.sign(attempt) !== Math.sign(correct)) return false;
  const ratio = Math.abs(attempt / correct);
  if (Math.abs(ratio - 1) < 1e-9) return false;
  const k = Math.log10(ratio);
  if (Math.abs(k - Math.round(k)) < 0.002 && Math.abs(Math.round(k)) <= 12) return true;
  return SLIP_FACTORS.some((f) => close(ratio, f, 0.002) || close(ratio, 1 / f, 0.002));
}

function wrong(id: string, skill: string): Diagnosis {
  const m = MISCONCEPTIONS[id];
  return { correct: false, misconception: id, skill: m?.skill ?? skill, feedback: m?.say };
}

/**
 * Grades a typed number. Order matters: a matching library mistake beats a generic "slip", and an exact answer wins
 * over everything. The first matching alternate (in the order the family listed them) is the one reported.
 */
export function diagnoseNumber(attempt: number, correct: number, alternates: Alternate[], skill: string, tol = 0.005): Diagnosis {
  if (!Number.isFinite(attempt)) return { correct: false, skill };
  if (close(attempt, correct, tol) || (Math.abs(attempt) < 1e-300 && Math.abs(correct) < 1e-300)) return { correct: true, skill };
  const first = alternates.filter((a) => a.id === "JV.GEN.NO_CONVERT" || a.id === "JV.GEN.INVERTED");
  for (const a of first) if (Number.isFinite(a.value) && close(attempt, a.value, tol)) return wrong(a.id, skill);
  if (isUnitFactor(attempt, correct)) return wrong("JV.GEN.UNIT_SLIP", skill);
  for (const a of alternates) if (!first.includes(a) && Number.isFinite(a.value) && close(attempt, a.value, tol)) return wrong(a.id, skill);
  if (close(attempt, correct, 0.1) && correct !== 0) return wrong("JV.GEN.ARITH_SLIP", skill);
  return { correct: false, skill };
}

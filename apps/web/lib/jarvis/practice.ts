import type { MathCandidate } from "../doubt/types";
import { equationFamily } from "./families/equation";
import type { ParsedProblem, Quantity } from "./types";
import { fmt } from "./parse/format";

/**
 * Practice: a new problem of the same kind, with different numbers, made by code. A model never makes numbers.
 * The caller checks that the lesson built from a variant is verified before it is offered.
 */

const RATIOS = [3, 1.5, 2.5, 0.6, 4, 2.2]; // object distance as a multiple of f: covers the regions a mirror or lens behaves differently in
const F_CM = [10, 12, 15, 20];
const FACTORS = [2, 0.5, 3, 1.5];

const round = (x: number) => Math.round(x * 100) / 100;

function opticsVariant(p: ParsedProblem, n: number): ParsedProblem | null {
  const f = p.givens.find((g) => g.symbol === "f");
  const u = p.givens.find((g) => g.symbol === "u");
  if (!f || !u || p.unknown !== "v" || p.givens.some((g) => g.symbol !== "f" && g.symbol !== "u")) return null;
  const unit = String(p.extra?.unit ?? "cm");
  const scale = Number(p.extra?.unitScale ?? 0.01);
  if (!(scale > 0)) return null;
  const currentRatio = Math.abs(u.value / f.value);
  const options = RATIOS.filter((r) => Math.abs(r - currentRatio) > 0.2);
  const ratio = options[n % options.length];
  const fAbs = F_CM[n % F_CM.length] * 0.01; // metres
  const uAbs = round(fAbs * ratio * 100) / 100;
  const sign = f.value < 0 ? -1 : 1;
  const shown = (si: number) => `${fmt(round(si / scale))} ${unit}`;
  const givens: Quantity[] = [
    { ...f, value: sign * fAbs, shown: shown(fAbs) },
    { ...u, value: uAbs, shown: shown(uAbs) },
  ];
  return { ...p, givens, missing: [], notes: [], confidence: 0.95 };
}

function formulaVariant(p: ParsedProblem, n: number): ParsedProblem | null {
  if (!p.unknown || !p.givens.length) return null;
  const factor = FACTORS[n % FACTORS.length];
  let changed = false;
  const givens = p.givens.map((g, i) => {
    // change the first typed number only, so the problem stays the same kind; keep constants (like g) as they were
    const m = /^\s*(-?\d+(?:\.\d+)?)\s*(.*)$/.exec(g.shown);
    if (i !== 0 || !m || g.shown.toLowerCase().includes("default") || g.value === 0) return g;
    changed = true;
    return { ...g, value: g.value * factor, shown: `${fmt(round(Number(m[1]) * factor))} ${m[2]}`.trim() };
  });
  return changed ? { ...p, givens, missing: [], notes: [], confidence: 0.95 } : null;
}

const SOLUTIONS = [4, 6, 3, 7, 5, 8, 2, 9];
const SLOPES = [2, 3, 4, 5, 6, 7];
const SHIFTS = [3, 4, 5, 6, 7, 8, 9];

/** "3x + 5" / "x - 4" / "-2x": a linear side written the way a student would. */
function side(a: number, b: number): string {
  const x = a === 1 ? "x" : a === -1 ? "-x" : `${a}x`;
  return b === 0 ? x : `${x} ${b < 0 ? "-" : "+"} ${Math.abs(b)}`;
}

/**
 * A linear equation of the same shape (one step, two steps, letters on both sides, a bracket) with new whole numbers
 * and a whole-number answer, so a learner can check it by hand. The exact solver reads it back before it is offered.
 */
function equationVariantAt(p: ParsedProblem, n: number): ParsedProblem | null {
  if (p.family !== "equation" || p.extra?.kind !== "linear_equation") return null;
  let c: MathCandidate;
  try {
    c = JSON.parse(String(p.extra?.json)) as MathCandidate;
  } catch {
    return null;
  }
  if (c.kind !== "poly_eq" || !c.lhs || !c.rhs || c.variable !== "x") return null;
  const nums = [...c.lhs, ...c.rhs].map((t) => Number(t));
  if (nums.some((v) => !Number.isInteger(v)) || c.lhs.length > 2 || c.rhs.length > 2) return null;
  const [bL = 0, aL = 0] = c.lhs.map(Number);
  const [bR = 0, aR = 0] = c.rhs.map(Number);
  if (aL === 0 || aL === aR) return null;
  const bracket = String(p.extra?.display ?? "").includes("(");
  const was = (bR - bL) / (aL - aR);
  const s = SOLUTIONS.filter((v) => v !== was)[n % (SOLUTIONS.length - 1)];
  const pick = (pool: number[], avoid: number, k: number) => {
    const options = pool.filter((v) => v !== avoid);
    return options[(n + k) % options.length];
  };
  const signed = (mag: number, like: number) => (like < 0 ? -mag : mag);
  let text: string;
  if (bracket) {
    // a(x + b) = d, or a(x + b) = cx + d
    const a = pick(SLOPES, Math.abs(aL), 0);
    const inner = signed(pick(SHIFTS, Math.abs(bL), 1), bL || 1);
    const c2 = aR === 0 ? 0 : pick([2, 3, 4], Math.abs(aR), 2);
    if (c2 === a) return null;
    const d = a * (s + inner) - c2 * s;
    text = `${a}(x ${inner < 0 ? "-" : "+"} ${Math.abs(inner)}) = ${c2 === 0 ? String(d) : side(c2, d)}`;
  } else if (aR === 0) {
    // one step (a x = d, x + b = d) or two steps (a x + b = d)
    const a = aL === 1 ? 1 : pick(SLOPES, Math.abs(aL), 0);
    const b = bL === 0 ? 0 : signed(pick(SHIFTS, Math.abs(bL), 1), bL);
    text = `${side(a, b)} = ${a * s + b}`;
  } else {
    // letters on both sides: a x + b = c x + d, with the bigger slope kept on the same side as before
    const hi = pick([4, 5, 6, 7], Math.max(aL, aR), 0);
    const lo = pick([2, 3], Math.min(aL, aR), 1);
    const b = bL === 0 ? 0 : signed(pick(SHIFTS, Math.abs(bL), 2), bL);
    const [a, c2] = aL > aR ? [hi, lo] : [lo, hi];
    const d = a * s + b - c2 * s;
    text = `${side(a, b)} = ${side(c2, d)}`;
  }
  const v = equationFamily.match(text);
  return v && v.extra?.kind === "linear_equation" ? v : null;
}

function equationVariant(p: ParsedProblem, n: number): ParsedProblem | null {
  for (let k = 0; k < 6; k++) {
    const v = equationVariantAt(p, n + k);
    if (v) return v;
  }
  return null;
}

/** A practice problem like `p`, number `n` (0, 1, 2 ...), or null when this kind of problem has no safe variant. */
export function practiceVariant(p: ParsedProblem, n: number): ParsedProblem | null {
  if (p.missing.length) return null;
  if (p.family === "mirror" || p.family === "lens") return opticsVariant(p, n);
  if (p.family === "formula") return formulaVariant(p, n);
  if (p.family === "equation") return equationVariant(p, n);
  return null;
}

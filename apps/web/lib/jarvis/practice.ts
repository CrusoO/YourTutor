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

/** A practice problem like `p`, number `n` (0, 1, 2 ...), or null when this kind of problem has no safe variant. */
export function practiceVariant(p: ParsedProblem, n: number): ParsedProblem | null {
  if (p.missing.length) return null;
  if (p.family === "mirror" || p.family === "lens") return opticsVariant(p, n);
  if (p.family === "formula") return formulaVariant(p, n);
  return null;
}

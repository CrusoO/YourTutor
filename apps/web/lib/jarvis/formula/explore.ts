import { computeUnknown } from "./solve";
import type { Formula, Vals } from "./types";

/** A "move one input and watch the output" challenge, found by search so the target is always reachable. */
export interface ExplorePlan {
  drag: string;
  min: number;
  max: number;
  step: number;
  target: number; // the value of the dragged input that makes the goal true
  predicate: "outputDoubled" | "outputHalved";
}

const POINTS = 400;

function crossing(g: (x: number) => number, lo: number, hi: number, x0: number): number | null {
  let best: number | null = null;
  let prevX = lo;
  let prevG = g(lo);
  for (let i = 1; i <= POINTS; i++) {
    const x = lo + ((hi - lo) * i) / POINTS;
    const gx = g(x);
    if (Number.isFinite(prevG) && Number.isFinite(gx) && (prevG === 0 || prevG * gx < 0)) {
      let a = prevX;
      let b = x;
      for (let k = 0; k < 60; k++) {
        const m = (a + b) / 2;
        if (g(a) * g(m) <= 0) b = m;
        else a = m;
      }
      const r = (a + b) / 2;
      if (best === null || Math.abs(r - x0) < Math.abs(best - x0)) best = r;
    }
    prevX = x;
    prevG = gx;
  }
  return best;
}

export function planExplore(f: Formula, unknown: string, vals: Vals, skip: string[] = []): ExplorePlan | null {
  const out0 = computeUnknown(f, unknown, vals);
  if (!Number.isFinite(out0) || out0 === 0) return null;
  for (const v of f.vars) {
    if (v.sym === unknown || v.default !== undefined || skip.includes(v.sym)) continue;
    const x0 = vals[v.sym];
    if (!Number.isFinite(x0) || x0 === 0) continue;
    const a = x0 / 4;
    const b = x0 * 4;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const out = (x: number) => computeUnknown(f, unknown, { ...vals, [v.sym]: x });
    for (const [predicate, factor] of [["outputDoubled", 2], ["outputHalved", 0.5]] as const) {
      const target = out0 * factor;
      const x = crossing((t) => out(t) - target, lo, hi, x0);
      if (x !== null && Number.isFinite(x) && x !== 0) {
        return { drag: v.sym, min: lo, max: hi, step: (hi - lo) / 200, target: x, predicate };
      }
    }
  }
  return null;
}

/** Is the current output close enough to the goal? Marking tolerance is 8% of the goal. */
export function goalReached(out0: number, out: number, predicate: "outputDoubled" | "outputHalved"): boolean {
  if (!Number.isFinite(out0) || !Number.isFinite(out) || out0 === 0) return false;
  const want = predicate === "outputDoubled" ? 2 : 0.5;
  return Math.abs(out / out0 - want) <= 0.08 * want;
}

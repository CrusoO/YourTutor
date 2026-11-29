import type { Alternate } from "./diagnose";
import { computeUnknown } from "./solve";
import type { Formula, Vals } from "./types";

/**
 * The wrong answers worth naming for a formula problem. Each one is the value the student would get from a specific
 * slip, computed by code from the same numbers. `raw` holds the numbers as typed (before unit conversion), when any
 * conversion happened.
 */
export function formulaAlternates(f: Formula, unknown: string, vals: Vals, raw: Vals | null, scale: number): Alternate[] {
  const out: Alternate[] = [];
  const correct = computeUnknown(f, unknown, vals);
  const given = f.vars.filter((v) => v.sym !== unknown && v.default === undefined && Number.isFinite(vals[v.sym]));
  const put = (id: string, value: number) => {
    if (Number.isFinite(value)) out.push({ id, value });
  };

  if (raw) {
    const r = computeUnknown(f, unknown, { ...vals, ...raw });
    put("JV.GEN.NO_CONVERT", r);
    put("JV.GEN.NO_CONVERT", r * scale);
  }
  put("JV.GEN.INVERTED", 1 / correct);

  for (let i = 0; i < given.length; i++) {
    for (let j = i + 1; j < given.length; j++) {
      const a = given[i].sym;
      const b = given[j].sym;
      put("JV.GEN.SWAPPED_ROLES", computeUnknown(f, unknown, { ...vals, [a]: vals[b], [b]: vals[a] }));
    }
  }
  for (const g of given) {
    const x = vals[g.sym];
    if (x > 0) put("JV.GEN.POWER_SLIP", computeUnknown(f, unknown, { ...vals, [g.sym]: Math.sqrt(x) }));
    put("JV.GEN.POWER_SLIP", computeUnknown(f, unknown, { ...vals, [g.sym]: x * x }));
  }
  for (let i = 0; i < given.length; i++) {
    for (let j = i + 1; j < given.length; j++) {
      const a = vals[given[i].sym];
      const b = vals[given[j].sym];
      put("JV.GEN.WRONG_OPERATION", a + b);
      put("JV.GEN.WRONG_OPERATION", Math.abs(a - b));
      put("JV.GEN.WRONG_OPERATION", a * b);
      if (b !== 0) put("JV.GEN.WRONG_OPERATION", a / b);
      if (a !== 0) put("JV.GEN.WRONG_OPERATION", b / a);
    }
  }
  put("JV.GEN.FACTOR_OF_TWO", correct * 2);
  put("JV.GEN.FACTOR_OF_TWO", correct / 2);
  put("JV.GEN.SIGN_ERROR", -correct);
  return out;
}

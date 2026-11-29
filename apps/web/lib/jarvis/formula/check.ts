import { DIMS, dimEq, dimMul, dimPow, NONE, type Dim } from "../parse/dims";
import type { Formula } from "./types";

/** Dimension of one term of the equation (a product of variables with exponents). */
export function termDim(f: Formula, term: Record<string, number>): Dim {
  let d: Dim = NONE;
  for (const [sym, e] of Object.entries(term)) {
    const v = f.vars.find((x) => x.sym === sym);
    if (!v) throw new Error(`unknown variable ${sym} in ${f.id}`);
    d = dimMul(d, dimPow(DIMS[v.dim], e));
  }
  return d;
}

/** True when every term of the equation has the same dimension (so the equation can be true in any unit system). */
export function homogeneous(f: Formula): boolean {
  const dims = f.terms.map((t) => termDim(f, t));
  return dims.every((d) => dimEq(d, dims[0]));
}

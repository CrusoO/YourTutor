import { DIMS, unitText } from "../parse/dims";
import { fmt } from "../parse/format";
import type { Answer, CheckResult, SolutionStep, Solution } from "../types";
import { say } from "../copy";
import { homogeneous } from "./check";
import type { Formula, Var, Vals } from "./types";

/** Displays a unit text the way students write it. */
export function prettyUnit(u: string): string {
  return u.replace(/\*/g, " ");
}

export function varOf(f: Formula, sym: string): Var {
  const v = f.vars.find((x) => x.sym === sym);
  if (!v) throw new Error(`no variable ${sym} in ${f.id}`);
  return v;
}

export function computeUnknown(f: Formula, unknown: string, vals: Vals): number {
  const entry = f.solve[unknown];
  if (!entry) return NaN;
  return entry[1](vals);
}

/** The expression for the unknown with the numbers put in, e.g. "100 / 10". */
export function substituteText(f: Formula, unknown: string, vals: Vals): string {
  const entry = f.solve[unknown];
  if (!entry) return "";
  const syms = f.vars.map((v) => v.sym).sort((a, b) => b.length - a.length);
  let out = entry[0];
  if (/^the /.test(out)) return out;
  const re = new RegExp(`(?<![A-Za-z0-9_])(${syms.join("|")})(?![A-Za-z0-9_])`, "g");
  out = out.replace(re, (s) => {
    const x = vals[s];
    if (x === undefined) return s;
    return x < 0 ? `(${fmt(x)})` : fmt(x);
  });
  return out.replace(/\*/g, "×");
}

export interface Display {
  unit: string;
  scale: number; // typed number * scale = SI
}

export function displayFor(v: Var, preferred?: Display): Display {
  if (v.show) return v.show;
  if (preferred) return preferred;
  return { unit: prettyUnit(unitText(DIMS[v.dim])), scale: 1 };
}

export function shownAnswer(v: Var, x: number, d: Display): string {
  return `${fmt(x / d.scale)} ${d.unit}`.trim();
}

const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/** Every check the "Checked by code" list shows. `verified` is true only when all of them pass. */
export function runChecks(f: Formula, unknown: string, vals: Vals): CheckResult[] {
  const out = vals[unknown];
  const u = varOf(f, unknown);
  const checks: CheckResult[] = [];
  let backOk = false;
  if (Number.isFinite(out)) {
    if (unknown !== f.forward) {
      const again = computeUnknown(f, f.forward, vals);
      backOk = near(again, vals[f.forward]);
    } else {
      const other = f.vars.find((v) => v.sym !== unknown && f.solve[v.sym]);
      backOk = other ? near(computeUnknown(f, other.sym, vals), vals[other.sym]) : true;
    }
  }
  checks.push({ id: "substitute_back", ok: backOk, detail: backOk ? "Putting the answer back into the formula gives the same numbers." : "The answer does not fit back into the formula." });
  const unitOk = homogeneous(f);
  checks.push({ id: "units", ok: unitOk, detail: unitOk ? `Every term of ${f.eq} has the same unit; the answer is in ${prettyUnit(unitText(DIMS[u.dim])) || "no unit"}.` : "The units on the two sides do not match." });
  const rangeOk = Number.isFinite(out) && (u.sign === "pos" ? out > 0 : u.sign === "nonneg" ? out >= 0 : true);
  checks.push({ id: "range", ok: rangeOk, detail: rangeOk ? "The answer is a possible size for this quantity." : "The answer is not a possible size for this quantity." });
  return checks;
}

export function buildSolution(f: Formula, unknown: string, vals: Vals, display?: Display): Solution {
  const u = varOf(f, unknown);
  const value = computeUnknown(f, unknown, vals);
  const full: Vals = { ...vals, [unknown]: value };
  const d = displayFor(u, display);
  const unit = unitText(DIMS[u.dim]);
  const shown = shownAnswer(u, value, d);
  const answer: Answer = { symbol: unknown, value, unit, shown };
  const steps: SolutionStep[] = [
    { say: say("core.step.formula", { eq: f.eq }), math: f.eq },
    { say: say("core.step.solve_for", { sym: unknown }), math: `${unknown} = ${f.solve[unknown]?.[0] ?? ""}` },
    { say: say("core.step.substitute"), math: `${unknown} = ${substituteText(f, unknown, vals)}` },
    { say: say("core.step.compute", { answer: shown }), math: `${unknown} = ${fmt(value)} ${prettyUnit(unit)}`.trim() },
    { say: say("core.step.check") },
  ];
  const checks = runChecks(f, unknown, full);
  return { answers: [answer], steps, checks, verified: checks.every((c) => c.ok) };
}

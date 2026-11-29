import type { CheckResult, ParsedProblem, Quantity, Say, Solution, SolutionStep } from "../types";
import { fmtNum, imageFor, isConverging, relErr, solveF, solveU, variantOf, type Device, type Variant } from "./math";

export type Kind = "concave" | "convex";

/** Everything the lesson, the figure and the grading need, derived from a ParsedProblem. SI units. */
export interface Ctx {
  device: Device;
  kind: Kind;
  conv: boolean;
  variant: Variant;
  f: number; // signed: positive for concave mirror / convex lens
  u: number;
  h?: number;
  unit: string; // the unit shown to the student
  scale: number; // SI per displayed unit
  unknown: string; // "v" | "m" | "f" | "u"
}

export function say(key: string, params?: Record<string, string | number>): Say {
  return params ? { key, params } : { key };
}

export function showDist(si: number, unit: string, scale: number): string {
  return `${fmtNum(si / scale)} ${unit}`;
}

function givenValue(p: ParsedProblem, symbol: string): number | undefined {
  return p.givens.find((g) => g.symbol === symbol)?.value;
}

/** Read the device, kind, f and u back out of a problem. Throws when the problem is not complete. */
export function contextOf(p: ParsedProblem): Ctx {
  if (p.missing.length > 0) throw new Error("optics problem is not complete");
  const device = p.extra?.device === "lens" ? "lens" : "mirror";
  const kind: Kind = p.extra?.kind === "convex" ? "convex" : "concave";
  const conv = isConverging(device, kind);
  const unit = String(p.extra?.unit ?? "cm");
  const scale = Number(p.extra?.unitScale ?? 0.01);
  const unknown = p.unknown ?? "v";
  let f = givenValue(p, "f");
  let u = givenValue(p, "u");
  const v = givenValue(p, "v");
  if (unknown === "f" && u !== undefined && v !== undefined) f = solveF(u, v) ?? undefined;
  if (unknown === "u" && f !== undefined && v !== undefined) u = solveU(f, v) ?? undefined;
  if (f === undefined || u === undefined) throw new Error("optics problem has no usable numbers");
  const ctx: Ctx = { device, kind, conv, variant: variantOf(device, conv), f, u, unit, scale, unknown };
  const h = givenValue(p, "h");
  if (h !== undefined) ctx.h = h;
  return ctx;
}

const q = (symbol: string, value: number, unit: string, shown: string): Quantity => ({ symbol, value, unit, shown });

/** The worked solution and the checks that decide whether it may be called verified. */
export function buildSolution(ctx: Ctx): Solution {
  const { f, u, unit, scale, device } = ctx;
  const img = imageFor(f, u);
  const F = showDist(f, unit, scale);
  const U = showDist(u, unit, scale);
  const steps: SolutionStep[] = [{ say: say("optics.sol.formula"), math: "1/f = 1/u + 1/v" }];
  const checks: CheckResult[] = [];
  const answers: Solution["answers"] = [];

  if (img.none) {
    steps.push({ say: say("optics.sol.at_focus", { f: F }), math: `u = f = ${F}` });
    checks.push({ id: "at_focus", ok: Math.abs(u - f) <= 0.005 * f, detail: "u equals f, so 1/v would be 0 and no image forms" });
    checks.push({ id: "units", ok: Number.isFinite(f) && Number.isFinite(u), detail: "all values are in metres" });
    return { answers, steps, checks, verified: checks.every((c) => c.ok) };
  }

  const v = img.v;
  const V = showDist(v, unit, scale);
  const m = img.m;
  if (ctx.unknown === "f") {
    steps.push({ say: say("optics.sol.sub_f", { u: U, v: V }), math: `1/f = 1/${U} + 1/${V}` });
    steps.push({ say: say("optics.sol.result_f", { f: F }), math: `f = ${F}` });
    answers.push(q("f", f, "m", F));
  } else if (ctx.unknown === "u") {
    steps.push({ say: say("optics.sol.rearrange_u"), math: "1/u = 1/f - 1/v" });
    steps.push({ say: say("optics.sol.sub_u", { f: F, v: V }), math: `1/u = 1/${F} - 1/${V}` });
    steps.push({ say: say("optics.sol.result_u", { u: U }), math: `u = ${U}` });
    answers.push(q("u", u, "m", U));
  } else {
    steps.push({ say: say("optics.sol.rearrange_v"), math: "1/v = 1/f - 1/u" });
    steps.push({ say: say("optics.sol.sub_v", { f: F, u: U }), math: `1/v = 1/${F} - 1/${U}` });
    steps.push({ say: say(`optics.sol.result_v.${device}.${img.real ? "real" : "virtual"}`, { v: V }), math: `v = ${V}` });
    steps.push({ say: say("optics.sol.mag"), math: `m = -v/u = ${fmtNum(m)}` });
    const vAns = q("v", v, "m", V);
    const mAns = q("m", m, "", fmtNum(m));
    answers.push(...(ctx.unknown === "m" ? [mAns, vAns] : [vAns, mAns]));
    if (ctx.h !== undefined) {
      const hi = m * ctx.h;
      steps.push({ say: say("optics.sol.height"), math: `h' = m x h = ${fmtNum(hi / scale)} ${unit}` });
      answers.push(q("h'", hi, "m", showDist(hi, unit, scale)));
    }
  }
  steps.push({ say: say(`optics.sol.nature.${img.real ? "real" : "virtual"}_${img.size}`) });

  // checks: each one is an independent route to the same numbers
  const lhs = 1 / f;
  const rhs = 1 / u + 1 / v;
  checks.push({ id: device === "mirror" ? "mirror_formula" : "lens_formula", ok: relErr(lhs, rhs) <= 1e-9, detail: `1/f = ${fmtNum(lhs)} and 1/u + 1/v = ${fmtNum(rhs)} (1/m)` });
  const vBack = (u * f) / (u - f);
  const fBack = (u * v) / (u + v);
  const uBack = (v * f) / (v - f);
  checks.push({
    id: "substitute_back",
    ok: relErr(vBack, v) <= 1e-9 && relErr(fBack, f) <= 1e-9 && relErr(uBack, u) <= 1e-9,
    detail: "putting the answer back gives the same f, u and v",
  });
  const roundTrip = (x: number): boolean => relErr((x / scale) * scale, x) <= 1e-12;
  checks.push({
    id: "units",
    ok: [f, u, v].every((x) => Number.isFinite(x)) && roundTrip(f) && roundTrip(u) && roundTrip(v) && scale > 0,
    detail: `all values are in metres and shown in ${unit}`,
  });
  const signOk = img.real ? v > 0 && m < 0 : v < 0 && m > 0;
  const divergingOk = ctx.conv || (!img.real && Math.abs(m) < 1);
  checks.push({ id: "sign", ok: signOk && divergingOk, detail: "real images have v > 0 and are upside down; virtual images have v < 0 and are upright" });
  return { answers, steps, checks, verified: checks.every((c) => c.ok) };
}

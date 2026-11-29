import type { Family, Missing, ParsedProblem, Quantity, Say } from "../types";
import { diagnoseOptics } from "./diagnose";
import { buildLesson } from "./lesson";
import { fmtNum, isConverging, solveF, solveU, variantOf, type Device } from "./math";
import { readOptics, UNIT_SCALE, type OpticsRead, type ReadValue } from "./read";
import { say, showDist } from "./solve";

const MAX_LENGTH = 1e6; // metres: anything bigger is a typing slip
const MIN_LENGTH = 1e-6;

const quantity = (symbol: string, value: number, shown: string): Quantity => ({ symbol, value, unit: "m", shown });

function okLength(x: number | undefined): boolean {
  return x === undefined || (Number.isFinite(x) && Math.abs(x) >= MIN_LENGTH && Math.abs(x) <= MAX_LENGTH);
}

function missingFor(key: "f" | "u", unit: string): Missing {
  return {
    key,
    label: say(`optics.ask.${key}`, { unit }),
    unit: "m",
    displayUnit: unit,
    scale: UNIT_SCALE[unit] ?? 0.01,
  };
}

function problemFrom(device: Device, r: OpticsRead): ParsedProblem | null {
  const f0 = r.f?.si;
  const uAbs = r.u ? Math.abs(r.u.si) : undefined;
  let vSigned: number | undefined;
  if (r.v) {
    const t = r.v.si;
    if (r.cartesian && device === "mirror") vSigned = -t;
    else vSigned = r.vVirtual ? -Math.abs(t) : t;
  }
  const h = r.h ? Math.abs(r.h.si) : undefined;
  if (![f0, uAbs, vSigned, h].every(okLength)) return null;
  if (f0 === 0 || uAbs === 0 || vSigned === 0 || h === 0) return null;

  // which kind: the words decide; without them the sign of f decides
  let kind = r.kind;
  if (!kind) {
    if (device === "mirror") kind = f0 !== undefined && f0 < 0 !== r.cartesian ? "convex" : "concave";
    else kind = f0 !== undefined && f0 < 0 ? "concave" : "convex";
  }
  const conv = isConverging(device, kind);

  let f = f0 === undefined ? undefined : conv ? Math.abs(f0) : -Math.abs(f0);
  const u = uAbs;
  let unknown: string = r.wantM ? "m" : "v";
  const missing: Missing[] = [];
  const givens: Quantity[] = [];
  const typed = (v: ReadValue | undefined, fallback: number): string => (v ? v.typed : showDist(fallback, r.unit, UNIT_SCALE[r.unit] ?? 0.01));

  if (f !== undefined && u !== undefined) {
    // forward problem: f and u decide everything (a v that was also typed is not used)
  } else if (u !== undefined && vSigned !== undefined) {
    const solved = solveF(u, vSigned);
    if (solved === null) return null;
    if (r.kindWord && solved > 0 !== conv) return null; // the typed numbers contradict the named device
    if (!r.kindWord) {
      kind = device === "mirror" ? (solved > 0 ? "concave" : "convex") : solved > 0 ? "convex" : "concave";
    }
    f = solved;
    unknown = "f";
  } else if (f !== undefined && vSigned !== undefined) {
    const solved = solveU(f, vSigned);
    if (solved === null) return null;
    unknown = "u";
  } else {
    unknown = r.wantM ? "m" : "v";
    if (f === undefined) missing.push(missingFor("f", r.unit));
    if (u === undefined) missing.push(missingFor("u", r.unit));
  }

  const finalConv = isConverging(device, kind);
  if (unknown === "f" && f !== undefined) f = finalConv ? Math.abs(f) : -Math.abs(f);

  if (unknown !== "f" && f !== undefined) givens.push(quantity("f", f, typed(r.f, f)));
  if (unknown !== "u" && u !== undefined) givens.push(quantity("u", u, typed(r.u, u)));
  if ((unknown === "f" || unknown === "u") && vSigned !== undefined) givens.push(quantity("v", vSigned, typed(r.v, vSigned)));
  if (h !== undefined) givens.push(quantity("h", h, typed(r.h, h)));

  let confidence = 0.5 + (r.kindWord ? 0.2 : 0) + (givens.length >= 2 ? 0.2 : 0.05) + (r.unitTyped ? 0.05 : -0.05);
  if (missing.length > 0) confidence -= 0.1;
  confidence = Math.min(0.95, Math.max(0.2, confidence));

  const unit = r.unit;
  return {
    family: device,
    topic: `${kind}_${device}`,
    givens,
    unknown,
    missing,
    notes: [...r.notes, ...(r.kindWord ? [] : ["optics.how.kind_assumed"])],
    confidence,
    extra: { device, kind, unit, unitScale: UNIT_SCALE[unit] ?? 0.01, assumed: r.kindWord ? 0 : 1 },
  };
}

export function readBackFor(p: ParsedProblem): Say {
  const device: Device = p.extra?.device === "lens" ? "lens" : "mirror";
  const kind = String(p.extra?.kind ?? "concave");
  const variant = variantOf(device, isConverging(device, kind));
  const have = (s: string): Quantity | undefined => p.givens.find((g) => g.symbol === s);
  const f = have("f");
  const u = have("u");
  const v = have("v");
  const suffix = f && u ? "fu" : u && v ? "uv" : f && v ? "fv" : f ? "f" : u ? "u" : "none";
  const params: Record<string, string> = {};
  if (f) params.f = f.shown;
  if (u) params.u = u.shown;
  if (v) params.v = v.shown;
  return say(`optics.readback.${variant}.${suffix}`, params);
}

export function makeOpticsFamily(device: Device): Family {
  return {
    id: device,
    match(text: string): ParsedProblem | null {
      const r = readOptics(device, text);
      return r ? problemFrom(device, r) : null;
    },
    complete(problem: ParsedProblem, key: string, valueSi: number): ParsedProblem {
      const slot = problem.missing.find((m) => m.key === key);
      if (!slot || !Number.isFinite(valueSi) || valueSi === 0) return problem;
      const unit = String(problem.extra?.unit ?? "cm");
      const kind = String(problem.extra?.kind ?? "concave");
      const conv = isConverging(device, kind);
      const mag = Math.abs(valueSi);
      const signed = key === "f" ? (conv ? mag : -mag) : mag;
      const shown = `${fmtNum(mag / slot.scale)} ${slot.displayUnit || unit}`;
      return {
        ...problem,
        givens: [...problem.givens, quantity(key, signed, shown)],
        missing: problem.missing.filter((m) => m.key !== key),
        notes: [...problem.notes, "optics.how.followup"],
        confidence: Math.min(0.95, problem.confidence + 0.2),
      };
    },
    readBack: readBackFor,
    lesson: buildLesson,
    diagnose: diagnoseOptics,
  };
}

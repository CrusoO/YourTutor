/**
 * Mirror and thin-lens maths. One sign convention for both devices ("real is positive"):
 *   1/f = 1/u + 1/v
 *   u > 0   the object is in front of the mirror / on the incoming side of the lens (a real object)
 *   v > 0   a real image (in front of a mirror, on the far side of a lens); v < 0 a virtual image
 *   f > 0   concave mirror or convex lens (converging); f < 0 convex mirror or concave lens (diverging)
 *   m = -v / u   (m < 0 upside down, m > 0 upright)
 * All lengths are SI metres here. Pure functions only.
 */

export type Device = "mirror" | "lens";
/** The four things the tutor can draw. */
export type Variant = "mirror_conv" | "mirror_div" | "lens_conv" | "lens_div";

/** An object within this share of f from F is treated as sitting at F (no image). */
export const FOCUS_TOL = 0.005;
/** Image size within this share of the object is "the same size". */
export const SIZE_TOL = 0.05;
/** An object within this share of 2f from 2f counts as "at C / at 2F". */
export const TWO_F_TOL = 0.03;

export interface ImageResult {
  none: boolean; // object at F: the rays leave parallel, no image forms
  v: number; // metres, real-is-positive; Infinity when none
  m: number; // magnification; Infinity when none
  real: boolean;
  upright: boolean;
  size: "bigger" | "smaller" | "same";
}

export function variantOf(device: Device, converging: boolean): Variant {
  return `${device}_${converging ? "conv" : "div"}` as Variant;
}

export function isConverging(device: Device, kind: string): boolean {
  return device === "mirror" ? kind === "concave" : kind === "convex";
}

export function imageFor(f: number, u: number, tol: number = FOCUS_TOL): ImageResult {
  if (!Number.isFinite(f) || f === 0) throw new RangeError("f must be a non-zero number");
  if (!Number.isFinite(u) || !(u > 0)) throw new RangeError("u must be a positive number");
  if (f > 0 && Math.abs(u - f) <= tol * f) {
    return { none: true, v: Infinity, m: Infinity, real: false, upright: false, size: "bigger" };
  }
  const v = (u * f) / (u - f);
  const m = -v / u;
  const a = Math.abs(m);
  const size = a > 1 + SIZE_TOL ? "bigger" : a < 1 - SIZE_TOL ? "smaller" : "same";
  return { none: false, v, m, real: v > 0, upright: m > 0, size };
}

/** Image distance from f and u. */
export function solveV(f: number, u: number): number {
  return imageFor(f, u, 0).v;
}

/** Focal length from u and v (both real-is-positive). Returns null when 1/u + 1/v is zero. */
export function solveF(u: number, v: number): number | null {
  if (!(u > 0) || v === 0 || !Number.isFinite(v)) return null;
  const s = 1 / u + 1 / v;
  return s === 0 ? null : 1 / s;
}

/** Object distance from f and v. Returns null when no real object distance gives that image. */
export function solveU(f: number, v: number): number | null {
  if (f === 0 || v === 0 || !Number.isFinite(f) || !Number.isFinite(v)) return null;
  const s = 1 / f - 1 / v;
  if (s === 0) return null;
  const u = 1 / s;
  return u > 0 && Number.isFinite(u) ? u : null;
}

export function magnification(u: number, v: number): number {
  return -v / u;
}

/** A radius of curvature gives f = R / 2 for a spherical mirror. */
export function focalFromRadius(r: number): number {
  return r / 2;
}

export function relErr(a: number, b: number): number {
  const d = Math.max(Math.abs(a), Math.abs(b), 1e-300);
  return Math.abs(a - b) / d;
}

/** Number text for readouts and steps: short, no trailing zeros, no locale. */
export function fmtNum(x: number): string {
  if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
  const a = Math.abs(x);
  if (a === 0) return "0";
  if (a >= 10000 || a < 0.01) return String(Number(x.toPrecision(3)));
  return String(Number(x.toFixed(2)));
}

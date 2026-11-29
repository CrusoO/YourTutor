import { describe, expect, it } from "vitest";
import { fmtNum, focalFromRadius, imageFor, isConverging, magnification, relErr, solveF, solveU, solveV, variantOf } from "@/lib/jarvis/optics/math";

// Textbook values, real-is-positive convention: 1/f = 1/u + 1/v, m = -v/u. Lengths in cm for readability.
type Row = { name: string; f: number; u: number; v: number; m: number; real: boolean; size: "bigger" | "smaller" | "same" };
const rows: Row[] = [
  // concave mirror and convex lens (f > 0): the same numbers
  { name: "beyond 2F, u=30 f=10", f: 10, u: 30, v: 15, m: -0.5, real: true, size: "smaller" },
  { name: "beyond 2F, u=40 f=10", f: 10, u: 40, v: 40 / 3, m: -1 / 3, real: true, size: "smaller" },
  { name: "at 2F, u=20 f=10", f: 10, u: 20, v: 20, m: -1, real: true, size: "same" },
  { name: "between F and 2F, u=15 f=10", f: 10, u: 15, v: 30, m: -2, real: true, size: "bigger" },
  { name: "between F and 2F, u=12 f=10", f: 10, u: 12, v: 60, m: -5, real: true, size: "bigger" },
  { name: "between F and 2F, u=18 f=12", f: 12, u: 18, v: 36, m: -2, real: true, size: "bigger" },
  { name: "inside F, u=5 f=10", f: 10, u: 5, v: -10, m: 2, real: false, size: "bigger" },
  { name: "inside F, u=8 f=10", f: 10, u: 8, v: -40, m: 5, real: false, size: "bigger" },
  { name: "inside F, u=6 f=12", f: 12, u: 6, v: -12, m: 2, real: false, size: "bigger" },
  { name: "far object, u=100 f=10", f: 10, u: 100, v: 100 / 9, m: -1 / 9, real: true, size: "smaller" },
  { name: "f=20, u=60", f: 20, u: 60, v: 30, m: -0.5, real: true, size: "smaller" },
  { name: "f=0.15 m scale, u=0.45", f: 0.15, u: 0.45, v: 0.225, m: -0.5, real: true, size: "smaller" },
  // convex mirror and concave lens (f < 0): always virtual, upright, smaller
  { name: "diverging, u=30 f=-10", f: -10, u: 30, v: -7.5, m: 0.25, real: false, size: "smaller" },
  { name: "diverging, u=10 f=-10", f: -10, u: 10, v: -5, m: 0.5, real: false, size: "smaller" },
  { name: "diverging, u=20 f=-10", f: -10, u: 20, v: -20 / 3, m: 1 / 3, real: false, size: "smaller" },
  { name: "diverging, u=5 f=-10", f: -10, u: 5, v: -10 / 3, m: 2 / 3, real: false, size: "smaller" },
  { name: "diverging, u=60 f=-15", f: -15, u: 60, v: -12, m: 0.2, real: false, size: "smaller" },
  { name: "diverging, u=15 f=-30", f: -30, u: 15, v: -10, m: 2 / 3, real: false, size: "smaller" },
];

describe("imageFor: textbook numbers for every region", () => {
  it.each(rows)("$name", ({ f, u, v, m, real, size }) => {
    const r = imageFor(f, u);
    expect(r.none).toBe(false);
    expect(r.v).toBeCloseTo(v, 9);
    expect(r.m).toBeCloseTo(m, 9);
    expect(r.real).toBe(real);
    expect(r.upright).toBe(!real);
    expect(r.size).toBe(size);
  });

  it.each(rows)("formula holds: $name", ({ f, u }) => {
    const r = imageFor(f, u);
    expect(relErr(1 / f, 1 / u + 1 / r.v)).toBeLessThan(1e-12);
    expect(r.m).toBeCloseTo(magnification(u, r.v), 12);
    expect(solveV(f, u)).toBeCloseTo(r.v, 12);
  });
});

describe("imageFor: special cases", () => {
  it("object at F gives no image", () => {
    const r = imageFor(10, 10);
    expect(r.none).toBe(true);
    expect(r.v).toBe(Infinity);
    expect(r.real).toBe(false);
  });
  it("object very near F still counts as at F (inside the tolerance)", () => {
    expect(imageFor(10, 10.04).none).toBe(true);
    expect(imageFor(10, 9.97).none).toBe(true);
    expect(imageFor(10, 10.2).none).toBe(false);
  });
  it("a tight tolerance of zero only matches exactly", () => {
    expect(imageFor(10, 10, 0).none).toBe(true);
    expect(imageFor(10, 10.0001, 0).none).toBe(false);
  });
  it("an object at F of a diverging device is not special", () => {
    const r = imageFor(-10, 10);
    expect(r.none).toBe(false);
    expect(r.v).toBeCloseTo(-5, 12);
  });
  it("very far object: the image sits at F", () => {
    expect(imageFor(0.1, 1e9).v).toBeCloseTo(0.1, 6);
    expect(imageFor(-0.1, 1e9).v).toBeCloseTo(-0.1, 6);
    expect(Math.abs(imageFor(0.1, 1e9).m)).toBeLessThan(1e-9);
  });
  it("object at the pole: the image is the same size and upright", () => {
    const r = imageFor(0.1, 1e-6);
    expect(r.m).toBeCloseTo(1, 4);
    expect(r.real).toBe(false);
    expect(r.size).toBe("same");
  });
  it("object at 2F: image at 2F, same size, upside down", () => {
    const r = imageFor(0.12, 0.24);
    expect(r.v).toBeCloseTo(0.24, 12);
    expect(r.m).toBeCloseTo(-1, 12);
    expect(r.size).toBe("same");
  });
  it.each([0, -1, NaN, Infinity])("rejects object distance %s", (u) => {
    expect(() => imageFor(10, u)).toThrow(RangeError);
  });
  it.each([0, NaN, Infinity])("rejects focal length %s", (f) => {
    expect(() => imageFor(f, 10)).toThrow(RangeError);
  });
});

describe("closed-form checks over a grid", () => {
  const fs = [0.05, 0.1, 0.25, 1, -0.05, -0.1, -1];
  const us = [0.011, 0.05, 0.07, 0.09, 0.11, 0.15, 0.19, 0.21, 0.3, 0.9, 2, 12];
  const cases = fs.flatMap((f) => us.map((u) => ({ f, u })));
  it.each(cases)("f=$f u=$u: 1/f = 1/u + 1/v and the three solvers agree", ({ f, u }) => {
    const r = imageFor(f, u, 0);
    if (r.none) return;
    expect(relErr(1 / f, 1 / u + 1 / r.v)).toBeLessThan(1e-9);
    expect(solveF(u, r.v)).toBeCloseTo(f, 9);
    const back = solveU(f, r.v);
    expect(back).not.toBeNull();
    expect(back as number).toBeCloseTo(u, 9);
    // sign rules
    if (f < 0) expect(r.v).toBeLessThan(0);
    if (f > 0 && u > f) expect(r.v).toBeGreaterThan(0);
    if (f > 0 && u < f) expect(r.v).toBeLessThan(0);
  });
});

describe("reverse solvers", () => {
  it("f from u and v (real image)", () => expect(solveF(30, 15)).toBeCloseTo(10, 12));
  it("f from u and v (virtual image)", () => expect(solveF(5, -10)).toBeCloseTo(10, 12));
  it("f from u and v gives a negative f for a diverging device", () => expect(solveF(30, -7.5)).toBeCloseTo(-10, 12));
  it("f is undefined when 1/u + 1/v is zero", () => expect(solveF(10, -10)).toBeNull());
  it("f rejects bad input", () => {
    expect(solveF(0, 5)).toBeNull();
    expect(solveF(5, 0)).toBeNull();
  });
  it("u from f and v", () => expect(solveU(10, 15)).toBeCloseTo(30, 12));
  it("u from f and a virtual v", () => expect(solveU(10, -10)).toBeCloseTo(5, 12));
  it("u is undefined when v equals f", () => expect(solveU(10, 10)).toBeNull());
  it("u is undefined when it would be negative", () => expect(solveU(-10, 15)).toBeNull());
  it("radius of curvature gives f = R/2", () => expect(focalFromRadius(0.4)).toBeCloseTo(0.2, 12));
});

describe("helpers", () => {
  it.each([
    [1 / 3, "0.33"],
    [30, "30"],
    [12.5, "12.5"],
    [0.005, "0.005"],
    [123456, "123000"],
    [0, "0"],
    [-7.5, "-7.5"],
  ])("fmtNum(%s) = %s", (x, text) => expect(fmtNum(x)).toBe(text));
  it("variantOf and isConverging agree", () => {
    expect(variantOf("mirror", isConverging("mirror", "concave"))).toBe("mirror_conv");
    expect(variantOf("mirror", isConverging("mirror", "convex"))).toBe("mirror_div");
    expect(variantOf("lens", isConverging("lens", "convex"))).toBe("lens_conv");
    expect(variantOf("lens", isConverging("lens", "concave"))).toBe("lens_div");
  });
});

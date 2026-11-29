import { describe, expect, it } from "vitest";
import { copyTables } from "@/lib/jarvis/copy";
import { figureIds, renderFigure } from "@/lib/jarvis/figures";
import { AX, FPX, OBJ_H, VIEW_H, VIEW_W } from "@/lib/jarvis/optics/figure";
import { imageFor } from "@/lib/jarvis/optics/math";
import type { FigureSpec, FigureView, Shape } from "@/lib/jarvis/types";

const ALL_CUES = ["image", "readouts", "ray1_in", "ray1_out", "ray3_in", "ray3_out", "focus"];

function spec(id: "mirror" | "lens", kind: string, f: number, u: number, drag = true): FigureSpec {
  const fa = Math.abs(f);
  return {
    id,
    params: { f, u },
    data: { kind, unit: "cm", unitScale: 0.01 },
    ...(drag ? { drag: { param: "u", min: (f > 0 ? 0.4 : 0.1) * fa, max: 3.6 * fa, step: fa / 20, label: { key: "optics.drag.object" } } } : {}),
  };
}

function view(s: FigureSpec, cues: string[] = ALL_CUES, params: Record<string, number> = {}): FigureView {
  return renderFigure(s, { params: { ...s.params, ...params }, cues });
}

function shape(v: FigureView, id: string): Shape | undefined {
  return v.shapes.find((s) => s.id === id);
}

type Line = Extract<Shape, { t: "line" }>;
function line(v: FigureView, id: string): Line {
  const s = shape(v, id);
  if (!s || s.t !== "line") throw new Error(`no line ${id}`);
  return s;
}

/** Where two infinite lines (each through two points) cross. */
function cross(a: Line, b: Line): [number, number] {
  const d1x = a.x2 - a.x1;
  const d1y = a.y2 - a.y1;
  const d2x = b.x2 - b.x1;
  const d2y = b.y2 - b.y1;
  const den = d1x * d2y - d1y * d2x;
  const t = ((b.x1 - a.x1) * d2y - (b.y1 - a.y1) * d2x) / den;
  return [a.x1 + t * d1x, a.y1 + t * d1y];
}

type Obj = Extract<Shape, { t: "object" }>;
function imageTip(v: FigureView): [number, number] {
  const s = shape(v, "image") as Obj;
  return [s.x, s.y - s.h];
}

describe("figure ids", () => {
  it("mirror and lens are registered", () => {
    expect(figureIds()).toEqual(expect.arrayContaining(["mirror", "lens"]));
  });
});

// each case: figure, kind, f (signed), u
const real: Array<["mirror" | "lens", string, number, number]> = [];
for (const u of [0.14, 0.15, 0.17, 0.2, 0.23, 0.26, 0.3, 0.34]) {
  real.push(["mirror", "concave", 0.1, u]);
  real.push(["lens", "convex", 0.1, u]);
}
real.push(["mirror", "concave", 0.37, 0.5], ["lens", "convex", 0.02, 0.05], ["mirror", "concave", 2, 5], ["lens", "convex", 0.5, 1.1]);

describe("rays meet at a real image", () => {
  it.each(real)("%s %s f=%s u=%s: ray1_out and ray3_out cross at the image tip", (id, kind, f, u) => {
    const v = view(spec(id, kind, f, u));
    const img = shape(v, "image");
    expect(img, "image drawn").toBeDefined();
    const [cx, cy] = cross(line(v, "ray1_out"), line(v, "ray3_out"));
    const [ix, iy] = imageTip(v);
    expect(cx).toBeCloseTo(ix, 6);
    expect(cy).toBeCloseTo(iy, 6);
    expect((img as Obj).style).toBe("image");
  });
  it.each(real)("%s %s f=%s u=%s: image is on the right side and upside down", (id, kind, f, u) => {
    const v = view(spec(id, kind, f, u));
    const i = shape(v, "image") as Obj;
    expect(i.h).toBeLessThan(0);
    const tipDistance = Math.abs(imageFor(f, u).m) * OBJ_H;
    expect(Math.abs(i.h)).toBeCloseTo(tipDistance, 6);
    expect(i.x).toBeGreaterThan(id === "mirror" ? 90 : 210); // in front of the mirror, beyond the lens
    expect(i.y).toBe(AX);
  });
});

const virtual: Array<["mirror" | "lens", string, number, number]> = [];
for (const u of [0.03, 0.045, 0.06]) {
  virtual.push(["mirror", "concave", 0.1, u], ["lens", "convex", 0.1, u]);
}
for (const u of [0.05, 0.1, 0.2, 0.3, 0.36]) {
  virtual.push(["mirror", "convex", -0.1, u], ["lens", "concave", -0.1, u]);
}

describe("virtual back-extensions meet at the virtual image", () => {
  it.each(virtual)("%s %s f=%s u=%s", (id, kind, f, u) => {
    const v = view(spec(id, kind, f, u));
    const img = shape(v, "image") as Obj;
    expect(img).toBeDefined();
    expect(img.style).toBe("virtualImage");
    expect(img.faded).toBe(true);
    expect(img.h).toBeGreaterThan(0); // upright
    const [ix, iy] = imageTip(v);
    const back1 = line(v, "back1");
    expect(back1.dashed).toBe(true);
    const other = id === "mirror" ? line(v, "back3") : line(v, "ray3_in");
    const [cx, cy] = cross(back1, other);
    expect(cx).toBeCloseTo(ix, 6);
    expect(cy).toBeCloseTo(iy, 6);
  });
  it.each(virtual)("%s %s f=%s u=%s: dashed lines only appear with the rays that make them", (id, kind, f, u) => {
    const v = view(spec(id, kind, f, u));
    expect(shape(v, "back1")?.cue).toBe("ray1_out");
    if (id === "mirror") expect(shape(v, "back3")?.cue).toBe("ray3_out");
  });
  it("no dashed lines for a real image", () => {
    const v = view(spec("mirror", "concave", 0.1, 0.3));
    expect(shape(v, "back1")).toBeUndefined();
    expect(shape(v, "back3")).toBeUndefined();
  });
});

describe("the rays follow the rules", () => {
  it("concave mirror: the parallel ray goes through F", () => {
    const v = view(spec("mirror", "concave", 0.1, 0.3));
    const l = line(v, "ray1_out");
    const slope = (l.y2 - l.y1) / (l.x2 - l.x1);
    const yAtF = l.y1 + slope * FPX;
    expect(yAtF).toBeCloseTo(AX, 6);
  });
  it("convex mirror: the parallel ray seems to come from F behind the mirror", () => {
    const v = view(spec("mirror", "convex", -0.1, 0.3));
    const l = line(v, "ray1_out");
    const slope = (l.y2 - l.y1) / (l.x2 - l.x1);
    expect(l.y1 - slope * FPX).toBeCloseTo(AX, 6);
  });
  it("convex lens: the parallel ray goes through F on the far side", () => {
    const v = view(spec("lens", "convex", 0.1, 0.3));
    const l = line(v, "ray1_out");
    const slope = (l.y2 - l.y1) / (l.x2 - l.x1);
    expect(l.y1 + slope * FPX).toBeCloseTo(AX, 6);
  });
  it("concave lens: the parallel ray seems to come from F on the object side", () => {
    const v = view(spec("lens", "concave", -0.1, 0.3));
    const l = line(v, "ray1_out");
    const slope = (l.y2 - l.y1) / (l.x2 - l.x1);
    expect(l.y1 - slope * FPX).toBeCloseTo(AX, 6);
  });
  it("the first incoming ray is horizontal and ends on the mirror", () => {
    const v = view(spec("mirror", "concave", 0.1, 0.3));
    const l = line(v, "ray1_in");
    expect(l.y1).toBe(l.y2);
    expect(l.y1).toBe(AX - OBJ_H);
    expect(l.x2).toBe(90);
  });
  it("the pole ray reflects at the same angle", () => {
    const v = view(spec("mirror", "concave", 0.1, 0.3));
    const a = line(v, "ray3_in");
    const b = line(v, "ray3_out");
    expect((b.y2 - b.y1) / (b.x2 - b.x1)).toBeCloseTo(-(a.y2 - a.y1) / (a.x2 - a.x1), 9);
  });
  it("the centre ray of a lens goes straight on", () => {
    const v = view(spec("lens", "convex", 0.1, 0.3));
    const a = line(v, "ray3_in");
    const b = line(v, "ray3_out");
    expect((b.y2 - b.y1) / (b.x2 - b.x1)).toBeCloseTo((a.y2 - a.y1) / (a.x2 - a.x1), 9);
  });
});

describe("scale and fit: F is fixed on the screen", () => {
  const fs = [0.001, 0.02, 0.1, 0.5, 3, 250];
  it.each(fs)("f=%s: F sits at the same pixel", (f) => {
    const v = view(spec("mirror", "concave", f, 3 * f));
    const pf = shape(v, "pt_F") as Extract<Shape, { t: "circle" }>;
    expect(pf.cx).toBe(90 + FPX);
    const pc = shape(v, "pt_C") as Extract<Shape, { t: "circle" }>;
    expect(pc.cx).toBe(90 + 2 * FPX);
  });
  it.each(fs)("f=%s: every shape stays inside the view box", (f) => {
    for (const [id, kind, sf] of [["mirror", "concave", f], ["mirror", "convex", -f], ["lens", "convex", f], ["lens", "concave", -f]] as const) {
      for (const k of [0.4, 0.8, 1.2, 1.9, 2.5, 3.6]) {
        const v = view(spec(id, kind, sf, k * f));
        for (const s of v.shapes) {
          if (s.t === "line") {
            for (const [x, y] of [[s.x1, s.y1], [s.x2, s.y2]]) {
              expect(x).toBeGreaterThanOrEqual(0);
              expect(x).toBeLessThanOrEqual(VIEW_W);
              expect(y).toBeGreaterThanOrEqual(0);
              expect(y).toBeLessThanOrEqual(VIEW_H);
            }
          }
          if (s.t === "object") {
            expect(s.x).toBeGreaterThanOrEqual(0);
            expect(s.x).toBeLessThanOrEqual(VIEW_W);
          }
        }
        expect(v.viewBox).toEqual({ w: 420, h: 240 });
      }
    }
  });
  it("an object farther than the drag range is drawn at the edge, with a note, and readouts use the real number", () => {
    const v = view(spec("mirror", "concave", 0.1, 5), ["readouts", "image"]);
    expect(v.note?.key).toBe("optics.note.clamped");
    const o = shape(v, "object") as Obj;
    expect(o.x).toBeCloseTo(90 + 3.6 * FPX, 6);
    expect(v.readouts[0].value.params?.n).toBe("500");
    expect(v.predicates.imageSmaller).toBe(true);
  });
});

describe("no image and off-screen images", () => {
  it("object at F: no image shape, a note once the image cue is on, predicate noImage", () => {
    const v = view(spec("mirror", "concave", 0.1, 0.1));
    expect(shape(v, "image")).toBeUndefined();
    expect(v.note?.key).toBe("optics.note.no_image");
    expect(v.predicates.noImage).toBe(true);
    expect(v.predicates.imageReal).toBe(false);
    expect(v.predicates.imageVirtual).toBe(false);
    expect(v.readouts.map((r) => r.value.key)).toEqual(["optics.val.dist", "optics.val.none", "optics.val.dash", "optics.nature.none"]);
  });
  it("the no-image note waits for the image cue", () => {
    const v = view(spec("mirror", "concave", 0.1, 0.1), []);
    expect(v.note).toBeUndefined();
  });
  it("lens at F behaves the same", () => {
    const v = view(spec("lens", "convex", 0.1, 0.1));
    expect(shape(v, "image")).toBeUndefined();
    expect(v.predicates.noImage).toBe(true);
  });
  it("an image that is too far to draw gets a note but keeps its predicates", () => {
    const v = view(spec("mirror", "concave", 0.1, 0.104));
    expect(shape(v, "image")).toBeUndefined();
    expect(v.note?.key).toBe("optics.note.offscreen");
    expect(v.predicates.imageReal).toBe(true);
    expect(v.predicates.imageBigger).toBe(true);
  });
  it("an image that is too tall gets the same note", () => {
    const v = view(spec("lens", "convex", 0.1, 0.12));
    expect(shape(v, "image")).toBeUndefined();
    expect(v.note?.key).toBe("optics.note.offscreen");
  });
});

describe("predicates", () => {
  const table: Array<["mirror" | "lens", string, number, number, Record<string, boolean>]> = [
    ["mirror", "concave", 0.1, 0.3, { imageReal: true, imageVirtual: false, imageBigger: false, imageSmaller: true, imageRealBigger: false, noImage: false }],
    ["mirror", "concave", 0.1, 0.15, { imageReal: true, imageBigger: true, imageSmaller: false, imageRealBigger: true }],
    ["mirror", "concave", 0.1, 0.2, { imageReal: true, imageBigger: false, imageSmaller: false }],
    ["mirror", "concave", 0.1, 0.05, { imageReal: false, imageVirtual: true, imageBigger: true, imageRealBigger: false }],
    ["lens", "convex", 0.1, 0.3, { imageReal: true, imageSmaller: true }],
    ["lens", "convex", 0.1, 0.05, { imageVirtual: true, imageBigger: true }],
    ["mirror", "convex", -0.1, 0.3, { imageVirtual: true, imageSmaller: true, imageReal: false, imageBigger: false, imageCloseInSize: false }],
    ["mirror", "convex", -0.1, 0.02, { imageVirtual: true, imageCloseInSize: true, imageTiny: false }],
    ["lens", "concave", -0.1, 0.2, { imageVirtual: true, imageTiny: false, imageSmaller: true }],
    ["lens", "concave", -0.1, 1.0, { imageTiny: true }],
  ];
  it.each(table)("%s %s f=%s u=%s", (id, kind, f, u, expected) => {
    const v = view(spec(id, kind, f, u));
    for (const [k, val] of Object.entries(expected)) expect(v.predicates[k], k).toBe(val);
  });
  it("predicates follow the dragged value in the state, not the spec", () => {
    const s = spec("mirror", "concave", 0.1, 0.3);
    expect(view(s, [], { u: 0.05 }).predicates.imageVirtual).toBe(true);
    expect(view(s, [], { u: 0.3 }).predicates.imageVirtual).toBe(false);
  });
  it("a diverging device never gives a real or a bigger image", () => {
    for (const [id, kind] of [["mirror", "convex"], ["lens", "concave"]] as const) {
      for (let u = 0.01; u < 0.4; u += 0.013) {
        const p = view(spec(id, kind, -0.1, u), [], { u }).predicates;
        expect(p.imageReal).toBe(false);
        expect(p.imageBigger).toBe(false);
      }
    }
  });
});

describe("cues, readouts, zones, handle", () => {
  it("rays and image only carry cues so the lesson controls when they appear", () => {
    const v = view(spec("mirror", "concave", 0.1, 0.3));
    for (const id of ["ray1_in", "ray1_out", "ray3_in", "ray3_out", "image"]) expect(shape(v, id)?.cue, id).toBe(id);
    expect(shape(v, "axis")?.cue).toBeUndefined();
    expect(shape(v, "object")?.cue).toBeUndefined();
    expect(shape(v, "mirror")?.cue).toBeUndefined();
  });
  it("readouts appear only after the readouts cue", () => {
    const s = spec("mirror", "concave", 0.1, 0.3);
    expect(view(s, []).readouts).toEqual([]);
    const r = view(s, ["readouts"]).readouts;
    expect(r.map((x) => x.label.key)).toEqual(["optics.read.u", "optics.read.v", "optics.read.m", "optics.read.nature"]);
    expect(r[0].value.params).toEqual({ n: "30", unit: "cm" });
    expect(r[1].value).toEqual({ key: "optics.val.v.mirror.real", params: { n: "15", unit: "cm" } });
    expect(r[2].value.params).toEqual({ n: "0.5" });
    expect(r[3].value.key).toBe("optics.nature.real_smaller");
  });
  it("readouts say virtual for a virtual image", () => {
    const r = view(spec("lens", "convex", 0.1, 0.05), ["readouts"]).readouts;
    expect(r[1].value.key).toBe("optics.val.v.lens.virtual");
    expect(r[3].value.key).toBe("optics.nature.virtual_bigger");
  });
  it("readouts use the unit the student typed", () => {
    const s: FigureSpec = { ...spec("mirror", "concave", 0.1, 0.3), data: { kind: "concave", unit: "mm", unitScale: 0.001 } };
    expect(view(s, ["readouts"]).readouts[0].value.params).toEqual({ n: "300", unit: "mm" });
  });
  it.each([
    ["mirror", "concave", ["behind", "PF", "FC", "beyond"]],
    ["mirror", "convex", ["front", "behindPF", "behindFar"]],
    ["lens", "convex", ["same", "lensF", "F2F", "beyond2F"]],
    ["lens", "concave", ["farSide", "nearLens", "beyondF"]],
  ] as const)("%s %s: zone ids match the predict choices", (id, kind, ids) => {
    const f = kind === "convex" && id === "mirror" ? -0.1 : kind === "concave" && id === "lens" ? -0.1 : 0.1;
    const v = view(spec(id, kind, f, 0.3));
    expect(v.zones.map((z) => z.id)).toEqual(ids);
    for (const z of v.zones) {
      expect(z.w).toBeGreaterThan(0);
      expect(z.x).toBeGreaterThanOrEqual(0);
      expect(z.x + z.w).toBeLessThanOrEqual(VIEW_W);
      expect(z.label.key).toBe(`optics.zone.${z.id}`);
      expect(z.short?.key).toBe(`optics.zone.short.${z.id}`);
      const tbl = copyTables();
      expect(tbl[`optics.zone.short.${z.id}`]).toBeTruthy();
      expect(tbl[`optics.zone.short.${z.id}`].length).toBeLessThanOrEqual(11);
      expect(tbl[`optics.zone.short.${z.id}`]).not.toContain("optics.");
    }
  });
  it("zones do not overlap", () => {
    for (const [id, kind, f] of [["mirror", "concave", 0.1], ["mirror", "convex", -0.1], ["lens", "convex", 0.1], ["lens", "concave", -0.1]] as const) {
      const zs = view(spec(id, kind, f, 0.3)).zones.slice().sort((a, b) => a.x - b.x);
      for (let i = 1; i < zs.length; i++) expect(zs[i].x).toBeGreaterThanOrEqual(zs[i - 1].x + zs[i - 1].w - 1e-9);
    }
  });
  it("the handle follows the object and exists only when dragging is allowed", () => {
    const v = view(spec("mirror", "concave", 0.1, 0.3));
    const o = shape(v, "object") as Obj;
    expect(v.handle).toBeDefined();
    expect(v.handle!.x + v.handle!.w / 2).toBeCloseTo(o.x, 9);
    const moved = view(spec("mirror", "concave", 0.1, 0.3), [], { u: 0.2 });
    expect(moved.handle!.x).toBeLessThan(v.handle!.x);
    expect(view(spec("mirror", "concave", 0.1, 0.3, false)).handle).toBeUndefined();
  });
  it("lens objects sit to the left of the lens and move right as u shrinks", () => {
    const far = shape(view(spec("lens", "convex", 0.1, 0.3)), "object") as Obj;
    const near = shape(view(spec("lens", "convex", 0.1, 0.15)), "object") as Obj;
    expect(far.x).toBeLessThan(near.x);
    expect(near.x).toBeLessThan(210);
  });
  it("the band appears only with its cue and params", () => {
    const s = spec("mirror", "concave", 0.1, 0.3);
    expect(shape(view(s, ["band"]), "band")).toBeUndefined();
    const v = view(s, ["band"], { band_from: 0.1, band_to: 0.2 });
    const b = shape(v, "band") as Extract<Shape, { t: "rect" }>;
    expect(b.cue).toBe("band");
    expect(b.x).toBeCloseTo(90 + FPX, 6);
    expect(b.w).toBeCloseTo(FPX, 6);
    expect(shape(view(s, [], { band_from: 0.1, band_to: 0.2 }), "band")).toBeUndefined();
  });
  it("has an alt text key for each of the four figures", () => {
    const keys = [
      view(spec("mirror", "concave", 0.1, 0.3)).alt.key,
      view(spec("mirror", "convex", -0.1, 0.3)).alt.key,
      view(spec("lens", "convex", 0.1, 0.3)).alt.key,
      view(spec("lens", "concave", -0.1, 0.3)).alt.key,
    ];
    expect(new Set(keys).size).toBe(4);
  });
  it("is deterministic", () => {
    const s = spec("lens", "convex", 0.1, 0.17);
    expect(JSON.stringify(view(s))).toBe(JSON.stringify(view(s)));
  });
});

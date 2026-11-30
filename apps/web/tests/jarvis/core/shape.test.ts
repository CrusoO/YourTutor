import { describe, expect, it } from "vitest";
import { buildAndCheck, checkMesh } from "@/lib/jarvis/scene/shape/check";
import { SHAPE_EXAMPLES } from "@/lib/jarvis/scene/shape/examples";
import { buildShape } from "@/lib/jarvis/scene/shape/mesh";
import { compileShape, distanceAt, partAt } from "@/lib/jarvis/scene/shape/sdf";
import type { ShapeNode, ShapeSpec } from "@/lib/jarvis/scene/shape/types";
import { declaredParts, validateShape } from "@/lib/jarvis/scene/shape/validate";

const spec = (root: ShapeNode, extra: Partial<ShapeSpec> = {}): ShapeSpec => ({ version: 1, root, ...extra });
const ball: ShapeNode = { kind: "sphere", r: 1 };
const errorsOf = (input: unknown) => validateShape(input).errors.join("\n");

describe("examples", () => {
  it("has eight examples", () => expect(SHAPE_EXAMPLES).toHaveLength(8));

  it.each(SHAPE_EXAMPLES.map((e) => [e.id, e] as const))("%s validates, builds and passes every check", (_id, ex) => {
    const v = validateShape(ex.spec);
    expect(v.errors).toEqual([]);
    expect(v.spec).toEqual(ex.spec); // already in its clean form
    const out = buildAndCheck(ex.spec);
    expect(out.errors).toEqual([]);
    expect(out.ok).toBe(true);
  });

  it.each(SHAPE_EXAMPLES.map((e) => [e.id, e] as const))("%s has every declared part in the mesh", (_id, ex) => {
    const mesh = buildShape(ex.spec);
    expect(mesh.parts).toEqual(declaredParts(ex.spec));
    const seen = new Set(Array.from(mesh.partIds).filter((p) => p >= 0));
    expect(seen.size).toBe(mesh.parts.length);
    mesh.anchors.forEach((a) => expect(a).not.toBeNull());
  });
});

describe("validateShape", () => {
  it("rejects things that are not objects and wrong versions", () => {
    expect(validateShape(null).ok).toBe(false);
    expect(validateShape("x").ok).toBe(false);
    expect(errorsOf({ version: 2, root: ball })).toMatch(/version/);
  });

  it("rejects unknown kinds and unknown keys, naming them", () => {
    expect(errorsOf(spec({ kind: "teapot" } as never))).toMatch(/unknown kind "teapot"/);
    expect(errorsOf(spec({ kind: "sphere", r: 1, radius: 2 } as never))).toMatch(/unknown key "radius"/);
    expect(errorsOf({ version: 1, root: ball, script: "x" })).toMatch(/unknown key "script"/);
  });

  it("rejects NaN, Infinity and wrong types", () => {
    expect(errorsOf(spec({ kind: "sphere", r: NaN }))).toMatch(/finite/);
    expect(errorsOf(spec({ kind: "sphere", r: Infinity }))).toMatch(/finite/);
    expect(errorsOf(spec({ kind: "sphere", r: "1" as never }))).toMatch(/must be a number/);
    expect(errorsOf(spec({ kind: "box", size: [1, 1] as never }))).toMatch(/exactly 3 numbers/);
  });

  it("rejects zero, negative and huge sizes", () => {
    expect(errorsOf(spec({ kind: "sphere", r: 0 }))).toMatch(/outside the allowed range/);
    expect(errorsOf(spec({ kind: "cylinder", r: -1, h: 1 }))).toMatch(/outside the allowed range/);
    expect(errorsOf(spec({ kind: "sphere", r: 500 }))).toMatch(/outside the allowed range/);
    expect(errorsOf(spec({ kind: "smoothUnion", k: 0, children: [ball] }))).toMatch(/blend k/);
    expect(errorsOf(spec({ kind: "taper", amount: 5, child: ball }))).toMatch(/taper amount/);
  });

  it("enforces the node limit", () => {
    const many: ShapeNode = { kind: "union", children: Array.from({ length: 16 }, () => ({ kind: "union", children: Array.from({ length: 4 }, () => ball) }) as ShapeNode) };
    expect(errorsOf(spec(many))).toMatch(/too many nodes/); // 1 + 16 + 64 = 81
    const sixtyFour: ShapeNode = { kind: "union", children: Array.from({ length: 15 }, () => ({ kind: "union", children: [ball, ball, ball] }) as ShapeNode) };
    expect(validateShape(spec(sixtyFour)).ok).toBe(true); // 1 + 15 + 45 = 61 nodes
  });

  it("enforces the depth limit", () => {
    let n: ShapeNode = ball;
    for (let i = 0; i < 8; i++) n = { kind: "move", by: [0, 0, 0], child: n };
    expect(errorsOf(spec(n))).toMatch(/nested too deep/);
    let ok: ShapeNode = ball;
    for (let i = 0; i < 7; i++) ok = { kind: "move", by: [0, 0, 0], child: ok };
    expect(validateShape(spec(ok)).ok).toBe(true);
  });

  it("rejects bad part ids, colour roles and too many children", () => {
    expect(errorsOf(spec({ kind: "sphere", r: 1, part: "Left Ventricle" }))).toMatch(/lower case/);
    expect(errorsOf(spec({ kind: "sphere", r: 1, colorRole: "pink" as never }))).toMatch(/must be one of/);
    expect(errorsOf(spec({ kind: "union", children: Array.from({ length: 17 }, () => ball) }))).toMatch(/1 to 16/);
    expect(errorsOf(spec({ kind: "union", children: [] }))).toMatch(/1 to 16/);
  });

  it("rejects degenerate lathe profiles", () => {
    const lathe = (profile: unknown) => errorsOf(spec({ kind: "lathe", profile } as never));
    expect(lathe([[1, 0], [1, 1]])).toMatch(/3 to 24/);
    expect(lathe(Array.from({ length: 25 }, (_, i) => [1 + (i % 2), i]))).toMatch(/3 to 24/);
    expect(lathe([[0, 0], [0, 1], [0, 2]])).toMatch(/on the axis/);
    expect(lathe([[1, 0], [1, 1], [1, 2]])).toMatch(/no area/);
    expect(lathe([[1, 0], [-1, 1], [1, 2]])).toMatch(/cannot be negative/);
    expect(lathe([[1, 0], [1, 0], [2, 1]])).toMatch(/same spot/);
    expect(lathe([[0, 0], [2, 2], [2, 0], [0, 2]])).toMatch(/crosses itself/);
  });

  it("rejects degenerate sweeps", () => {
    const sweep = (points: unknown) => errorsOf(spec({ kind: "sweep", points } as never));
    expect(sweep([[0, 0, 0, 1]])).toMatch(/2 to 24/);
    expect(sweep([[0, 0, 0, 1], [0, 0, 0, 1]])).toMatch(/same place/);
    expect(sweep([[0, 0, 0, 0], [0, 1, 0, 1]])).toMatch(/tube radius/);
    expect(sweep([[0, 0, 0], [0, 1, 0]])).toMatch(/four numbers/);
  });

  it("gives a part two colour roles only once", () => {
    const two = spec({ kind: "union", children: [{ kind: "sphere", r: 1, part: "a", colorRole: "accent" }, { kind: "sphere", r: 1, part: "a", colorRole: "danger" }] });
    expect(errorsOf(two)).toMatch(/two different colour roles/);
  });

  it("is deterministic and does not change its input", () => {
    const input = JSON.parse(JSON.stringify(SHAPE_EXAMPLES[0].spec));
    const a = validateShape(input), b = validateShape(input);
    expect(a).toEqual(b);
    expect(input).toEqual(SHAPE_EXAMPLES[0].spec);
    expect(validateShape({ version: 1, root: { kind: "sphere", r: 1 }, name: undefined }).ok).toBe(true);
  });

  it("drops nothing it should keep, and fills in nothing odd", () => {
    const v = validateShape(spec({ kind: "scale", by: 2, child: ball }));
    expect(v.spec?.root).toEqual({ kind: "scale", by: 2, child: { kind: "sphere", r: 1 } });
  });
});

describe("sdf", () => {
  it("measures a sphere", () => {
    const s = spec({ kind: "sphere", r: 2 });
    expect(distanceAt(s, [0, 0, 0])).toBeCloseTo(-2);
    expect(distanceAt(s, [3, 0, 0])).toBeCloseTo(1);
  });

  it("measures every primitive as inside at the centre and outside far away", () => {
    const kinds: ShapeNode[] = [
      { kind: "sphere", r: 1 }, { kind: "box", size: [1, 2, 3] }, { kind: "capsule", r: 0.5, h: 1 }, { kind: "cylinder", r: 1, h: 2 },
      { kind: "cone", r: 1, h: 2 }, { kind: "torus", R: 1, r: 0.3 }, { kind: "ellipsoid", radii: [1, 2, 3] },
      { kind: "lathe", profile: [[0, -1], [1, -1], [1, 1], [0, 1]] }, { kind: "sweep", points: [[0, -1, 0, 0.5], [0, 1, 0, 0.5]] },
    ];
    for (const k of kinds) {
      const s = spec(k);
      const inside = k.kind === "torus" ? [1, 0, 0] : k.kind === "lathe" ? [0.5, 0, 0] : [0, 0, 0];
      expect(distanceAt(s, inside as [number, number, number]), k.kind).toBeLessThan(0);
      expect(distanceAt(s, [30, 30, 30]), k.kind).toBeGreaterThan(0);
    }
  });

  it("combines with union, subtract, intersect and smoothUnion", () => {
    const a: ShapeNode = { kind: "sphere", r: 1 };
    const b: ShapeNode = { kind: "move", by: [1.5, 0, 0], child: { kind: "sphere", r: 1 } };
    const at = (n: ShapeNode, p: [number, number, number]) => distanceAt(spec(n), p);
    expect(at({ kind: "union", children: [a, b] }, [1.5, 0, 0])).toBeLessThan(0);
    expect(at({ kind: "subtract", base: a, cut: b }, [0.9, 0, 0])).toBeGreaterThan(0);
    expect(at({ kind: "subtract", base: a, cut: b }, [-0.5, 0, 0])).toBeLessThan(0);
    expect(at({ kind: "intersect", children: [a, b] }, [0.75, 0, 0])).toBeLessThan(0);
    expect(at({ kind: "intersect", children: [a, b] }, [-0.5, 0, 0])).toBeGreaterThan(0);
    // the blend fills the neck between two touching spheres a little
    const far: ShapeNode = { kind: "move", by: [2.2, 0, 0], child: { kind: "sphere", r: 1 } };
    const hard = at({ kind: "union", children: [a, far] }, [1.1, 0.7, 0]);
    const soft = at({ kind: "smoothUnion", k: 0.8, children: [a, far] }, [1.1, 0.7, 0]);
    expect(soft).toBeLessThan(hard);
  });

  it("moves, rotates and scales", () => {
    const cyl: ShapeNode = { kind: "cylinder", r: 0.5, h: 4 };
    const s = (n: ShapeNode, p: [number, number, number]) => distanceAt(spec(n), p);
    expect(s({ kind: "move", by: [5, 0, 0], child: ball }, [5, 0, 0])).toBeLessThan(0);
    expect(s(cyl, [0, 1.8, 0])).toBeLessThan(0);
    expect(s({ kind: "rotate", deg: [0, 0, 90], child: cyl }, [1.8, 0, 0])).toBeLessThan(0);
    expect(s({ kind: "rotate", deg: [0, 0, 90], child: cyl }, [0, 1.8, 0])).toBeGreaterThan(0);
    expect(s({ kind: "scale", by: [3, 1, 1], child: ball }, [2.5, 0, 0])).toBeLessThan(0);
    expect(s({ kind: "scale", by: [3, 1, 1], child: ball }, [0, 2.5, 0])).toBeGreaterThan(0);
  });

  it("applies taper, bend and twist", () => {
    const tall: ShapeNode = { kind: "box", size: [1, 4, 1] };
    const s = (n: ShapeNode, p: [number, number, number]) => distanceAt(spec(n), p);
    // taper 0.4: at y=2 the width is 0.2 of the original, so x=0.4 is outside; at y=-2 it is 1.8 wide, so x=0.8 is inside
    expect(s({ kind: "taper", amount: 0.4, child: tall }, [0.4, 1.9, 0])).toBeGreaterThan(0);
    expect(s({ kind: "taper", amount: 0.4, child: tall }, [0.8, -1.9, 0])).toBeLessThan(0);
    // bend towards +x: the top of the bar leans over to +x
    const bent: ShapeNode = { kind: "bend", amount: 0.5, child: tall };
    expect(s(bent, [0, 0, 0])).toBeLessThan(0);
    expect(s(bent, [0, 1.9, 0])).toBeGreaterThan(0);
    // twist turns the far end round, so a thin bar off-centre moves
    const bar: ShapeNode = { kind: "box", size: [2, 4, 0.2] };
    expect(s({ kind: "twist", amount: 1, child: bar }, [0.9, 1.5, 0])).toBeGreaterThan(0);
    expect(s(bar, [0.9, 1.5, 0])).toBeLessThan(0);
  });

  it("says which part owns a point", () => {
    const s = spec({
      kind: "union",
      children: [
        { kind: "sphere", r: 1, part: "left" },
        { kind: "move", by: [4, 0, 0], child: { kind: "sphere", r: 1, part: "right" } },
        { kind: "move", by: [0, 4, 0], child: { kind: "sphere", r: 1 } },
      ],
    });
    expect(partAt(s, [1, 0, 0])).toBe("left");
    expect(partAt(s, [4, 1, 0])).toBe("right");
    expect(partAt(s, [0, 4, 1])).toBeNull();
    expect(compileShape(s).parts).toEqual(["left", "right"]);
  });

  it("gives the wall of a cut to the cutter's part", () => {
    const s = spec({
      kind: "subtract",
      base: { kind: "sphere", r: 2, part: "body" },
      cut: { kind: "move", by: [2, 0, 0], child: { kind: "sphere", r: 1, part: "pit" } },
    });
    expect(partAt(s, [1.05, 0, 0])).toBe("pit");
    expect(partAt(s, [-2, 0, 0])).toBe("body");
  });
});

describe("buildShape", () => {
  const first = SHAPE_EXAMPLES[0].spec;

  it("is deterministic: the same spec gives identical bytes", () => {
    for (const ex of SHAPE_EXAMPLES) {
      const a = buildShape(ex.spec), b = buildShape(ex.spec);
      expect(Buffer.from(a.positions.buffer).equals(Buffer.from(b.positions.buffer)), ex.id).toBe(true);
      expect(Buffer.from(a.normals.buffer).equals(Buffer.from(b.normals.buffer)), ex.id).toBe(true);
      expect(Buffer.from(a.indices.buffer).equals(Buffer.from(b.indices.buffer)), ex.id).toBe(true);
      expect(Buffer.from(a.partIds.buffer).equals(Buffer.from(b.partIds.buffer)), ex.id).toBe(true);
    }
  });

  it("fits the box, has unit normals, valid indices and faces outward", () => {
    const m = buildShape(first);
    expect(m.positions.length).toBe(m.normals.length);
    expect(m.partIds.length).toBe(m.positions.length / 3);
    expect(Math.max(...Array.from(m.positions).map(Math.abs))).toBeCloseTo(1, 1);
    for (let v = 0; v < m.positions.length / 3; v++) {
      expect(Math.hypot(m.normals[v * 3], m.normals[v * 3 + 1], m.normals[v * 3 + 2])).toBeCloseTo(1, 3);
    }
    expect(Math.max(...Array.from(m.indices))).toBeLessThan(m.positions.length / 3);
    expect(m.indices.length % 3).toBe(0);
    expect(checkMesh(first, m).stats.volume).toBeGreaterThan(0.1);
  });

  it("caps and clamps the resolution", () => {
    expect(buildShape(first, { resolution: 500 }).resolution).toBe(64);
    expect(buildShape(first, { resolution: 1 }).resolution).toBe(8);
    expect(buildShape(first).resolution).toBe(40);
    const lo = buildShape(first, { resolution: 16 }), hi = buildShape(first, { resolution: 48 });
    expect(hi.indices.length).toBeGreaterThan(lo.indices.length);
  });

  it("builds a 20-node spec at resolution 40 in a sane time", () => {
    const twenty = SHAPE_EXAMPLES.find((e) => e.id === "gear")!.spec; // 1 + 1 + 16 + 3 + ... about 25 nodes
    buildShape(twenty); // warm up
    const t0 = performance.now();
    const m = buildShape(twenty, { resolution: 40 });
    const ms = performance.now() - t0;
    expect(m.indices.length).toBeGreaterThan(0);
    expect(ms).toBeLessThan(3000); // aim is ~300 ms; the bound is loose so CI is not flaky
  });
});

describe("checkMesh", () => {
  const find = (r: { findings: { severity: string; message: string }[] }, re: RegExp) => r.findings.find((f) => re.test(f.message));

  it("catches an empty shape", () => {
    const s = validateShape(spec({ kind: "subtract", base: ball, cut: { kind: "sphere", r: 3 } })).spec!;
    const r = buildAndCheck(s);
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toMatch(/empty/);
  });

  it("catches a shape that is cut off at the edge of the build box", () => {
    const s = spec({ kind: "sphere", r: 1 });
    const m = buildShape(s);
    const clipped = { ...m, clipped: true };
    expect(find(checkMesh(s, clipped), /edge of the build box/)?.severity).toBe("error");
  });

  it("catches out-of-bounds or broken coordinates", () => {
    const s = spec({ kind: "sphere", r: 1 });
    const m = buildShape(s);
    const wild = { ...m, positions: Float32Array.from(m.positions) };
    wild.positions[0] = 5;
    expect(find(checkMesh(s, wild), /outside the expected box/)?.severity).toBe("error");
    wild.positions[0] = NaN;
    expect(find(checkMesh(s, wild), /not numbers/)?.severity).toBe("error");
  });

  it("catches disconnected pieces, and accepts them when expected", () => {
    const two: ShapeNode = { kind: "union", children: [ball, { kind: "move", by: [4, 0, 0], child: ball }] };
    const bad = buildAndCheck(spec(two));
    expect(bad.ok).toBe(false);
    expect(bad.errors.join(" ")).toMatch(/2 separate pieces/);
    expect(buildAndCheck(spec(two, { expectComponents: 2 })).ok).toBe(true);
  });

  it("notes when fewer pieces than expected", () => {
    const r = buildAndCheck(spec(ball, { expectComponents: 2 }));
    expect(r.ok).toBe(true);
    expect(r.notes.join(" ")).toMatch(/1 piece/);
  });

  it("catches holes in the skin", () => {
    const s = spec(ball);
    const m = buildShape(s);
    const holed = { ...m, indices: m.indices.slice(0, Math.floor(m.indices.length / 3 / 2) * 3 - 0) };
    expect(find(checkMesh(s, holed), /holes/)?.severity).toBe("error");
  });

  it("catches an inside-out mesh", () => {
    const s = spec(ball);
    const m = buildShape(s);
    const flipped = Uint32Array.from(m.indices);
    for (let t = 0; t < flipped.length; t += 3) { const x = flipped[t + 1]; flipped[t + 1] = flipped[t + 2]; flipped[t + 2] = x; }
    expect(find(checkMesh(s, { ...m, indices: flipped }), /inside out/)?.severity).toBe("error");
  });

  it("catches a shape with almost no volume", () => {
    const r = buildAndCheck(spec({ kind: "box", size: [4, 4, 0.01] }));
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toMatch(/almost no volume|empty/);
  });

  it("catches a declared part that never appears", () => {
    // the pit is carved out of the body, and the buried ball sits wholly inside it
    const buried = spec({
      kind: "union",
      children: [
        { kind: "sphere", r: 2, part: "shell" },
        { kind: "sphere", r: 0.5, part: "hidden" },
      ],
    });
    const r = buildAndCheck(buried);
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toMatch(/part "hidden" is declared but does not appear/);
  });

  it("returns validation errors for bad input without building", () => {
    const r = buildAndCheck({ version: 1, root: { kind: "sphere", r: -1 } });
    expect(r.ok).toBe(false);
    expect(r.mesh).toBeNull();
    expect(r.errors[0]).toMatch(/spec\.root\.r/);
  });

  it("every example is a closed, outward-facing surface", () => {
    for (const ex of SHAPE_EXAMPLES) {
      const r = buildAndCheck(ex.spec);
      expect(r.report!.stats.volume, ex.id).toBeGreaterThan(0.02);
      expect(r.report!.stats.components, ex.id).toBe(ex.spec.expectComponents ?? 1);
    }
  });
});

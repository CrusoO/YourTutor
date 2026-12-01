import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as three from "three";
import { describe, expect, it } from "vitest";
import { SCENES } from "@/lib/jarvis/scene/library";
import { PROCEDURAL } from "@/lib/jarvis/scene/objects-procedural";
import { FALLBACK_PALETTE, type BuiltObject } from "@/lib/jarvis/scene/three-build";
import type { Object3DScene } from "@/lib/jarvis/scene/types";

/**
 * An object is checked against what the real structure looks like, not only against "the mesh is sound". The facts live in
 * packages/shared/fixtures/scene_objects/structure.json (plain statements a subject reviewer can read and sign). Here each one is
 * measured on the built mesh. An object with no entry cannot ship.
 */
type Rule = { rel: string; a: string; b?: string; n?: number; within?: string[]; fact: string };
type Spec = Record<string, { reviewed: boolean; rules: Rule[] }>;
const SPEC = JSON.parse(readFileSync(resolve(process.cwd(), "../../packages/shared/fixtures/scene_objects/structure.json"), "utf-8")) as Spec;
const entries = Object.entries(SPEC).filter(([k]) => !k.startsWith("_"));

interface Cluster { box: three.Box3; volume: number; fill: number }
interface Measured { box: three.Box3; clusters: Cluster[]; mass: three.Vector3 }

/** Closed-mesh volume of one mesh in world space (sum of signed tetrahedra). */
function meshVolume(m: three.Mesh): number {
  m.updateWorldMatrix(true, false);
  const pos = m.geometry.getAttribute("position");
  const idx = m.geometry.index;
  const a = new three.Vector3(), b = new three.Vector3(), c = new three.Vector3();
  let v = 0;
  const n = idx ? idx.count : pos.count;
  for (let i = 0; i < n; i += 3) {
    const [i0, i1, i2] = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2];
    a.fromBufferAttribute(pos, i0).applyMatrix4(m.matrixWorld);
    b.fromBufferAttribute(pos, i1).applyMatrix4(m.matrixWorld);
    c.fromBufferAttribute(pos, i2).applyMatrix4(m.matrixWorld);
    v += a.dot(b.cross(c)) / 6;
  }
  return Math.abs(v);
}

function measure(built: BuiltObject, id: string): Measured | null {
  const part = built.parts.get(id);
  if (!part) return null;
  built.root.updateMatrixWorld(true);
  const kids = part.group.children.length ? [...part.group.children] : [part.group];
  const boxes = kids.map((k) => new three.Box3().setFromObject(k));
  // children whose boxes touch are one thing (a nucleus is a shell, a nucleolus and chromatin); apart, they are separate instances
  const parent = kids.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) if (boxes[i].intersectsBox(boxes[j])) parent[find(i)] = find(j);
  const groups = new Map<number, number[]>();
  kids.forEach((_, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), i]));
  const clusters: Cluster[] = [...groups.values()].map((members) => {
    const box = new three.Box3();
    let volume = 0;
    for (const i of members) {
      box.union(boxes[i]);
      kids[i].traverse((n) => {
        if ((n as three.Mesh).isMesh) volume += meshVolume(n as three.Mesh);
      });
    }
    const size = box.getSize(new three.Vector3());
    return { box, volume, fill: volume / Math.max(1e-9, size.x * size.y * size.z) };
  });
  const box = new three.Box3();
  clusters.forEach((c) => box.union(c.box));
  // where the part's surface sits on average: a stray vessel or tube cannot drag it, unlike a bounding box
  const mass = new three.Vector3(), p = new three.Vector3();
  let count = 0;
  part.group.traverse((n) => {
    const m = n as three.Mesh;
    if (!m.isMesh) return;
    const pos = m.geometry.getAttribute("position");
    // only the vertices a mesh actually draws (a half-mesh shares its parent's vertex array and uses some of the triangles)
    const used = m.geometry.index ? new Set<number>(Array.from(m.geometry.index.array as ArrayLike<number>)) : null;
    for (let i = 0; i < pos.count; i++) {
      if (used && !used.has(i)) continue;
      mass.add(p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld));
      count++;
    }
  });
  mass.divideScalar(Math.max(1, count));
  return { box, clusters, mass };
}

const vol = (b: three.Box3) => { const s = b.getSize(new three.Vector3()); return s.x * s.y * s.z; };
const centre = (b: three.Box3) => b.getCenter(new three.Vector3());
const TOL = 0.03;

function check(built: BuiltObject, r: Rule): string | null {
  const a = measure(built, r.a);
  const b = r.b ? measure(built, r.b) : null;
  if (r.rel === "absent") return a ? `${r.a} must not exist` : null;
  if (!a) return `${r.a} is missing`;
  if (r.b && !b) return `${r.b} is missing`;
  switch (r.rel) {
    case "left_of": return a.mass.x < b!.mass.x - TOL ? null : `${r.a} is not left of ${r.b}`;
    case "above": return a.mass.y > b!.mass.y + TOL ? null : `${r.a} is not above ${r.b}`;
    case "in_front_of": return a.mass.z > b!.mass.z + TOL ? null : `${r.a} is not in front of ${r.b}`;
    case "larger": return vol(a.box) > vol(b!.box) ? null : `${r.a} is not larger than ${r.b}`;
    case "overlaps": return a.box.intersectsBox(b!.box) ? null : `${r.a} does not meet ${r.b}`;
    case "apart": return a.box.intersectsBox(b!.box) ? `${r.a} touches ${r.b}` : null;
    case "inside": {
      const o = b!.box.clone().expandByScalar(TOL);
      return o.containsBox(a.box) ? null : `${r.a} sticks out of ${r.b}`;
    }
    case "centred": {
      const whole = new three.Box3().setFromObject(built.root);
      const w = whole.getSize(new three.Vector3()).x;
      return Math.abs(centre(a.box).x - centre(whole).x) < w * 0.1 ? null : `${r.a} is not in the middle`;
    }
    case "count_at_least": return a.clusters.length >= r.n! ? null : `${r.a} has ${a.clusters.length}, needs at least ${r.n}`;
    case "count_exactly": return a.clusters.length === r.n ? null : `${r.a} has ${a.clusters.length}, needs exactly ${r.n}`;
    case "largest_inside": {
      const size = (id: string) => Math.max(...(measure(built, id)?.clusters.map((c) => vol(c.box)) ?? [0]));
      const mine = size(r.a);
      return (r.within ?? []).every((o) => o === r.a || size(o) < mine) ? null : `${r.a} is not the largest of ${(r.within ?? []).join(", ")}`;
    }
    case "boxy": return Math.max(...a.clusters.map((c) => c.fill)) >= 0.75 ? null : `${r.a} is not boxy enough`;
    case "round": return Math.max(...a.clusters.map((c) => c.fill)) <= 0.6 ? null : `${r.a} is not round enough`;
    default: return `unknown rule ${r.rel}`;
  }
}

describe("every built-by-maths object has a structure spec, and its mesh keeps to it", () => {
  it("has a spec for every object, with a plain fact on every rule", () => {
    for (const p of PROCEDURAL) expect(SPEC[p.id], `${p.id} has no entry in structure.json`).toBeDefined();
    for (const [id, e] of entries) {
      expect(PROCEDURAL.some((p) => p.id === id), `structure.json names ${id}, which does not exist`).toBe(true);
      expect(e.rules.length, id).toBeGreaterThan(3);
      for (const r of e.rules) expect(r.fact.length, `${id}: ${r.rel} ${r.a}`).toBeGreaterThan(10);
    }
  });

  it("every part a rule names is a real part of that object", () => {
    for (const [id, e] of entries) {
      const parts = PROCEDURAL.find((p) => p.id === id)!.parts;
      for (const r of e.rules) for (const n of [r.a, r.b, ...(r.within ?? [])]) if (n && r.rel !== "absent") expect(parts, `${id}: ${n}`).toContain(n);
    }
  });

  it.each(entries.map(([id, e]) => [id, e] as const))("%s: the built mesh keeps every structural fact", (id, e) => {
    const built = PROCEDURAL.find((p) => p.id === id)!.build(three, FALLBACK_PALETTE);
    const failures = e.rules.map((r) => check(built, r)).filter((f): f is string => f !== null);
    expect(failures).toEqual([]);
  });

  it("a library lesson that names one of these objects uses exactly its parts", () => {
    for (const s of SCENES.filter((x): x is Object3DScene => x.concept === "object3d")) {
      const p = PROCEDURAL.find((o) => o.id === s.objectId);
      if (!p) continue;
      expect(s.parts.map((x) => x.id).sort(), s.id).toEqual([...p.parts].sort());
    }
  });
});

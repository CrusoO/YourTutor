import * as three from "three";
import { describe, expect, it } from "vitest";
import { SCENES } from "@/lib/jarvis/scene/library";
import { PROCEDURAL } from "@/lib/jarvis/scene/objects-procedural";
import { STRUCTURE, checkObject } from "@/lib/jarvis/scene/structure-check";
import { FALLBACK_PALETTE } from "@/lib/jarvis/scene/three-build";
import type { Object3DScene } from "@/lib/jarvis/scene/types";

/**
 * An object is checked against what the real structure looks like, not only against "the mesh is sound". The facts live in
 * packages/shared/fixtures/scene_objects/structure.json (plain statements a subject reviewer can read and sign). The measuring code is
 * lib/jarvis/scene/structure-check.ts, shared with the reviewer's checklist page. An object with no entry cannot ship.
 */
const entries = Object.entries(STRUCTURE);

describe("every built-by-maths object has a structure spec, and its mesh keeps to it", () => {
  it("has a spec for every object, with a plain fact on every rule", () => {
    for (const p of PROCEDURAL) expect(STRUCTURE[p.id], `${p.id} has no entry in structure.json`).toBeDefined();
    for (const [id, e] of entries) {
      expect(PROCEDURAL.some((p) => p.id === id), `structure.json names ${id}, which does not exist`).toBe(true);
      expect(e.rules.length, id).toBeGreaterThan(3);
      for (const r of e.rules) expect(r.fact.length, `${id}: ${r.rel} ${r.a}`).toBeGreaterThan(10);
    }
  });

  it("every part a rule names is a real part of that object", () => {
    for (const [id, e] of entries) {
      const parts = PROCEDURAL.find((p) => p.id === id)!.parts;
      for (const r of e.rules) for (const n of [r.a, r.b, r.center, ...(r.within ?? [])]) if (n && r.rel !== "absent") expect(parts, `${id}: ${n}`).toContain(n);
    }
  });

  it.each(entries.map(([id, e]) => [id, e] as const))("%s: the built mesh keeps every structural fact", (id, e) => {
    const built = PROCEDURAL.find((p) => p.id === id)!.build(three, FALLBACK_PALETTE);
    const failures = checkObject(three, built, e.rules).filter((f): f is string => f !== null);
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

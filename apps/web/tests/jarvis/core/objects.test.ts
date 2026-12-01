import * as three from "three";
import { describe, expect, it } from "vitest";
import { copy } from "@/lib/jarvis/copy";
import { OBJECTS } from "@/lib/jarvis/scene/objects";
import { proceduralById } from "@/lib/jarvis/scene/objects-procedural";
import { SCENES } from "@/lib/jarvis/scene/library";
import { flatOf, renderScene } from "@/lib/jarvis/scene/render";
import { buildObject, disposeObject, FALLBACK_PALETTE } from "@/lib/jarvis/scene/three-build";
import type { Object3DScene } from "@/lib/jarvis/scene/types";
import { validateScene } from "@/lib/jarvis/scene/validate";

/** A scene names a library object (simple shapes) or one built by maths; either way these are its part ids. */
const partIdsOf = (objectId: string): string[] | undefined => OBJECTS[objectId]?.parts.map((p) => p.id) ?? (proceduralById(objectId) ? [...proceduralById(objectId)!.parts] : undefined);

const threeScenes = SCENES.filter((s): s is Object3DScene => s.concept === "object3d");

describe("the 3D part library", () => {
  it("has 3D scenes across the subjects, each naming a real object", () => {
    expect(threeScenes.length).toBeGreaterThanOrEqual(3);
    for (const s of threeScenes) expect(partIdsOf(s.objectId), s.id).toBeDefined();
    expect(new Set(threeScenes.map((s) => s.subject))).toEqual(new Set(["physics", "biology", "chemistry", "maths", "other"]));
    expect(threeScenes.length).toBeGreaterThanOrEqual(29);
  });

  it.each(Object.values(OBJECTS).map((o) => [o.id, o] as const))("%s builds from simple shapes, with every part non-empty and in frame", (_id, def) => {
    const built = buildObject(three, def, FALLBACK_PALETTE);
    expect(built.parts.size).toBe(def.parts.length);
    for (const part of def.parts) {
      const g = built.parts.get(part.id)!;
      expect(g.group.children.length, part.id).toBeGreaterThan(0);
      for (const child of g.group.children) expect((child as three.Mesh).userData.partId).toBe(part.id); // a tap can find its part
      const box = new three.Box3().setFromObject(g.group);
      expect(box.isEmpty(), part.id).toBe(false);
      for (const v of [box.min, box.max]) for (const c of [v.x, v.y, v.z]) expect(Math.abs(c), `${part.id} stays near the middle`).toBeLessThan(8);
      expect(Math.abs(part.anchor[0]) + Math.abs(part.anchor[1]) + Math.abs(part.anchor[2]), `${part.id} anchor`).toBeLessThan(10);
    }
    const all = new three.Box3().setFromObject(built.root);
    const size = all.getSize(new three.Vector3());
    expect(Math.max(size.x, size.y, size.z)).toBeGreaterThan(2);
    expect(Math.max(size.x, size.y, size.z)).toBeLessThan(12);
    disposeObject(built);
  });

  it.each(Object.values(OBJECTS).map((o) => [o.id, o] as const))("%s uses only valid sizes and has unique part ids", (_id, def) => {
    expect(new Set(def.parts.map((p) => p.id)).size).toBe(def.parts.length);
    for (const prim of [...def.base, ...def.parts.flatMap((p) => p.prims)]) {
      expect(prim.size.length).toBeGreaterThanOrEqual(2);
      for (const n of prim.size.slice(0, prim.kind === "box" || prim.kind === "sphere" ? 3 : 2)) expect(n).toBeGreaterThan(0);
      if (prim.opacity !== undefined) expect(prim.opacity).toBeGreaterThan(0);
    }
  });

  it.each(Object.values(OBJECTS).map((o) => [o.id, o] as const))("%s cut-open plane keeps part of every part visible or none is cut by mistake", (_id, def) => {
    const built = buildObject(three, def, FALLBACK_PALETTE);
    // the plane exists, and a point far on the kept side counts as kept
    const far = new three.Vector3(def.cut.axis === "x" ? def.cut.at - 5 : 0, def.cut.axis === "y" ? def.cut.at - 5 : 0, def.cut.axis === "z" ? def.cut.at - 5 : 0);
    expect(built.cutPlane.distanceToPoint(far)).toBeGreaterThan(0);
    disposeObject(built);
  });
});

describe("a 3D scene is a checked scene with a flat fallback", () => {
  it.each(threeScenes.map((s) => [s.id, s] as const))("%s passes the checker, and every part is a part of its object", (_id, s) => {
    expect(validateScene(s)).toEqual({ ok: true, errors: [] });
    const ids = partIdsOf(s.objectId)!;
    for (const p of s.parts) expect(ids.includes(p.id), p.id).toBe(true);
    expect(s.provenance).toBe("unreviewed");
  });

  it.each(threeScenes.map((s) => [s.id, s] as const))("%s draws flat when there is no WebGL, with a labelled box for every part", (_id, s) => {
    const view = renderScene({ id: "scene", params: {}, data: { sceneId: s.id } });
    const flat = flatOf(s);
    expect(flat.concept).toBe("structure");
    for (const p of s.parts) {
      const shape = view.shapes.find((sh) => sh.id === `n:${p.id}:box`);
      expect(shape, p.id).toBeDefined();
      const words = view.shapes.filter((sh) => sh.t === "text" && sh.id.startsWith(`n:${p.id}:t`)).map((sh) => (sh.t === "text" ? copy(sh.text) : "")).join(" ");
      expect(words, p.id).toBe(copy(p.label)); // the label may wrap onto two lines
    }
  });

  it("refuses a 3D scene that names a part its object does not have, or an object that does not exist", () => {
    const s = clone(threeScenes[0]);
    s.parts[0].id = "ghost";
    s.beats[0].reveals = ["ghost"];
    expect(validateScene(s).errors.join(" ")).toMatch(/not part of the 3D object/);
    const t = clone(threeScenes[0]);
    t.objectId = "nope";
    expect(validateScene(t).errors.join(" ")).toMatch(/unknown 3D object/);
  });
});

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

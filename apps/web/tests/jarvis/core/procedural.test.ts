import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import * as three from "three";
import { describe, expect, it } from "vitest";
import { DEMO_OBJECTS, demoObjectWire } from "@/lib/jarvis/demo-shapes";
import { HEART_PARTS, bodyPoint } from "@/lib/jarvis/scene/heart3d";
import { PROCEDURAL, proceduralById } from "@/lib/jarvis/scene/objects-procedural";
import { FALLBACK_PALETTE, disposeObject } from "@/lib/jarvis/scene/three-build";
import { sceneFromWire } from "@/lib/jarvis/scene/wire";

type Wire = { scene: { beats: Array<{ say: string; reveals: string[]; acts?: unknown[] }>; [k: string]: unknown } };
const heartWire = (): Wire => structuredClone(demoObjectWire("how does the heart work")) as Wire;

function checksum(root: three.Object3D): { meshes: number; verts: number; sum: number } {
  let meshes = 0, verts = 0, sum = 0;
  root.traverse((n) => {
    const m = n as three.Mesh;
    if (!m.geometry) return;
    meshes++;
    const p = m.geometry.getAttribute("position");
    verts += p.count;
    for (let i = 0; i < p.count; i += 17) sum += p.getX(i) * 1.1 + p.getY(i) * 1.3 + p.getZ(i) * 1.7;
  });
  return { meshes, verts, sum };
}

describe("objects built by maths (the realistic heart)", () => {
  it("is registered, and its part ids are the ones the scene names", () => {
    expect(proceduralById("heart")?.parts).toEqual([...HEART_PARTS]);
    expect(PROCEDURAL.map((p) => p.id)).toContain("heart");
    expect(proceduralById("nope")).toBeUndefined();
  });

  it("builds every part with real geometry, none of it broken", () => {
    const built = proceduralById("heart")!.build(three, FALLBACK_PALETTE);
    expect([...built.parts.keys()].sort()).toEqual([...HEART_PARTS].sort());
    for (const [id, p] of built.parts) {
      let tris = 0;
      p.group.traverse((n) => {
        const m = n as three.Mesh;
        if (!m.geometry) return;
        const pos = m.geometry.getAttribute("position");
        for (let i = 0; i < pos.count; i += 7) {
          expect(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)), `${id} has a non-finite vertex`).toBe(true);
        }
        tris += m.geometry.index ? m.geometry.index.count / 3 : pos.count / 3;
        expect(m.userData.partId, `${id}: a mesh is not tagged with its part`).toBe(id);
      });
      expect(tris, id).toBeGreaterThan(50);
      expect(p.anchor.length(), `${id} anchor`).toBeGreaterThan(0.3);
    }
    const box = new three.Box3().setFromObject(built.root);
    const size = box.getSize(new three.Vector3());
    expect(size.y).toBeGreaterThan(2.5);
    expect(size.y).toBeLessThan(5);
    disposeObject(built);
  });

  it("is deterministic: the same call gives the same mesh", () => {
    const a = checksum(proceduralById("heart")!.build(three, FALLBACK_PALETTE).root);
    const b = checksum(proceduralById("heart")!.build(three, FALLBACK_PALETTE).root);
    expect(a).toEqual(b);
  });

  it("the two ventricles together cover the whole ventricle surface, with no gap", () => {
    const built = proceduralById("heart")!.build(three, FALLBACK_PALETTE);
    const count = (id: string) => {
      let t = 0;
      built.parts.get(id)!.group.traverse((n) => {
        const m = n as three.Mesh;
        if (m.geometry && m.userData.partId === id && m.geometry.getAttribute("color")) t += m.geometry.index!.count / 3;
      });
      return t;
    };
    // the grid is 90 x 120 cells, two triangles each
    expect(count("left-ventricle") + count("right-ventricle")).toBe(90 * 120 * 2);
    const total = 90 * 120 * 2;
    expect(count("left-ventricle")).toBeGreaterThan(total * 0.25); // both sides are real, sizeable parts
    expect(count("right-ventricle")).toBeGreaterThan(total * 0.25);
  });

  it("the body surface is a closed, tapered shape with its apex at the bottom", () => {
    const top = bodyPoint(0.5, 1.0), apex = bodyPoint(-0.9, 1.0);
    expect(Math.hypot(top[0], top[2])).toBeGreaterThan(Math.hypot(apex[0], apex[2]));
    expect(bodyPoint(-1, 0)[1]).toBeLessThan(bodyPoint(1, 0)[1]);
  });
});

describe("a scene can name a built-by-maths object, and the new actions are checked", () => {
  it("the demo heart is that object, and it passes the same checks as any model scene", () => {
    const w = heartWire();
    expect(w.scene.object).toBe("heart");
    expect(w.scene.shape).toBeUndefined();
    const s = sceneFromWire(w.scene);
    expect(s?.concept).toBe("object3d");
    if (s?.concept === "object3d") expect(s.objectId).toBe("heart");
  });

  it("refuses an object name we do not have, and a part the object does not have", () => {
    const a = heartWire();
    a.scene.object = "dragon";
    expect(sceneFromWire(a.scene)).toBeNull();
    const b = heartWire();
    (b.scene.parts as Array<{ id: string }>)[0].id = "wing";
    expect(sceneFromWire(b.scene)).toBeNull();
  });

  it("accepts x-ray (whole object or one part) and focus on a part, and refuses a focus with no part", () => {
    const ok = heartWire();
    ok.scene.beats[2].acts = [{ kind: "xray" }, { kind: "focus", part: "aorta" }];
    expect(sceneFromWire(ok.scene)).not.toBeNull();
    const one = heartWire();
    one.scene.beats[2].acts = [{ kind: "xray", part: "right-ventricle" }];
    expect(sceneFromWire(one.scene)).not.toBeNull();
    const bad = heartWire();
    bad.scene.beats[2].acts = [{ kind: "focus" }];
    expect(sceneFromWire(bad.scene)).toBeNull();
    const bad2 = heartWire();
    bad2.scene.beats[2].acts = [{ kind: "focus", part: "wing" }];
    expect(sceneFromWire(bad2.scene)).toBeNull();
  });
});

describe.each(PROCEDURAL.map((d) => [d.id, d] as const))("every built-by-maths object: %s", (_id, def) => {
  it("builds exactly the parts it declares, each tagged and with real, finite geometry", () => {
    const built = def.build(three, FALLBACK_PALETTE);
    expect([...built.parts.keys()].sort()).toEqual([...def.parts].sort());
    for (const [id, p] of built.parts) {
      let tris = 0;
      p.group.traverse((n) => {
        const m = n as three.Mesh;
        if (!m.geometry) return;
        const pos = m.geometry.getAttribute("position");
        for (let i = 0; i < pos.count; i += 5) expect(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i)), `${id} has a non-finite vertex`).toBe(true);
        tris += m.geometry.index ? m.geometry.index.count / 3 : pos.count / 3;
        expect(m.userData.partId).toBe(id);
      });
      expect(tris, id).toBeGreaterThanOrEqual(6); // real geometry (the flat faces of a pyramid are only a few triangles each)
    }
    disposeObject(built);
  });

  it("is deterministic", () => {
    expect(checksum(def.build(three, FALLBACK_PALETTE).root)).toEqual(checksum(def.build(three, FALLBACK_PALETTE).root));
  });

  it("its demo explanation passes the same checks as a model scene, names only its own parts, and acts", () => {
    const d = DEMO_OBJECTS.find((o) => o.object === def.id);
    expect(d, `a demo for ${def.id}`).toBeDefined();
    const w = demoObjectWire(`how does the ${def.id.replace("-", " ")} work`) as Wire;
    expect(w.scene.object).toBe(def.id);
    expect(sceneFromWire(w.scene)).not.toBeNull();
    expect(Object.keys(d!.parts).sort()).toEqual([...def.parts].sort());
    expect(w.scene.beats.some((b) => (b.acts?.length ?? 0) > 0)).toBe(true);
  });
});

describe("the ready-object list is shared with the server", () => {
  it("matches packages/shared/fixtures/scene_objects/objects.json exactly (same ids, same parts, same order)", () => {
    const shared = JSON.parse(readFileSync(resolve(process.cwd(), "../../packages/shared/fixtures/scene_objects/objects.json"), "utf-8")) as Record<string, string[]>;
    expect(Object.fromEntries(PROCEDURAL.map((p) => [p.id, [...p.parts]]))).toEqual(shared);
  });
});

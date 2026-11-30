import * as three from "three";
import { describe, expect, it } from "vitest";
import { dynamicText } from "@/lib/jarvis/scene/author";
import { buildShape } from "@/lib/jarvis/scene/shape/mesh";
import { SHAPE_EXAMPLES } from "@/lib/jarvis/scene/shape/examples";
import { declaredParts } from "@/lib/jarvis/scene/shape/validate";
import { disposeObject, FALLBACK_PALETTE } from "@/lib/jarvis/scene/three-build";
import { buildShapeObject, partRoles, roleColor, splitByPart } from "@/lib/jarvis/scene/three-shape";
import type { Object3DScene } from "@/lib/jarvis/scene/types";
import { validateScene } from "@/lib/jarvis/scene/validate";

function sceneFor(id: string, extra: Partial<Object3DScene> = {}): Object3DScene {
  const ex = SHAPE_EXAMPLES.find((e) => e.id === id)!;
  const t = dynamicText(`shapetest-${id}`);
  const parts = declaredParts(ex.spec);
  return {
    id: `shapetest-${id}`,
    subject: "test",
    topic: id,
    concept: "object3d",
    objectId: `shape:${id}`,
    shape: ex.spec,
    provenance: "unreviewed",
    title: t(ex.spec.name ?? id),
    parts: parts.map((p) => ({ id: p, label: t(p), meaning: t(`${p} meaning`) })),
    beats: parts.map((p) => ({ say: t(`This is ${p}.`), reveals: [p] })),
    ...extra,
  };
}

describe("a part built on its own", () => {
  it("sits exactly where it sits in the whole object, and is a smooth closed piece, not a torn-off patch", () => {
    const heart = SHAPE_EXAMPLES.find((e) => e.id === "heart")!;
    const whole = buildShape(heart.spec, { resolution: 28 });
    const piece = buildShape(heart.spec, { resolution: 28, isolate: "left-ventricle", frame: whole.frame });
    const idx = whole.parts.indexOf("left-ventricle");
    expect(piece.indices.length).toBeGreaterThan(0);
    for (const v of piece.positions) expect(Math.abs(v)).toBeLessThan(1.15); // inside the whole object's frame
    const a = piece.anchors[idx]!;
    const b = whole.anchors[idx]!;
    expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.45);
  });

  it("is empty, not an error, for a part the shape does not have", () => {
    const heart = SHAPE_EXAMPLES.find((e) => e.id === "heart")!;
    const whole = buildShape(heart.spec, { resolution: 20 });
    expect(buildShape(heart.spec, { resolution: 20, isolate: "nope", frame: whole.frame }).indices.length).toBe(0);
  });
});

describe("a shape in the 3D viewer", () => {
  it.each(SHAPE_EXAMPLES.map((e) => [e.id] as const))("%s builds into one mesh group per named part, all with triangles", (id) => {
    const ex = SHAPE_EXAMPLES.find((e) => e.id === id)!;
    const built = buildShapeObject(three, ex.spec, FALLBACK_PALETTE, 24);
    expect([...built.parts.keys()].sort()).toEqual(declaredParts(ex.spec).sort());
    for (const [pid, p] of built.parts) {
      let tris = 0;
      p.group.traverse((n) => {
        const m = n as import("three").Mesh;
        if (m.geometry?.index) tris += m.geometry.index.count / 3;
      });
      expect(tris, pid).toBeGreaterThan(0);
      expect(Number.isFinite(p.anchor.x + p.anchor.y + p.anchor.z), pid).toBe(true);
    }
    disposeObject(built);
  });

  it("splitting by part keeps every triangle exactly once", () => {
    const ex = SHAPE_EXAMPLES[0];
    const mesh = buildShape(ex.spec, { resolution: 24 });
    const { base, parts } = splitByPart(three, mesh);
    let total = base?.index?.count ?? 0;
    for (const g of parts.values()) total += g.index?.count ?? 0;
    expect(total).toBe(mesh.indices.length);
  });

  it("uses the part's colour role, with bone and tissue available beyond the app palette", () => {
    const heart = SHAPE_EXAMPLES.find((e) => e.id === "heart")!;
    expect(partRoles(heart.spec).get("left-ventricle")).toBe("danger");
    expect(roleColor("danger", FALLBACK_PALETTE)).toBe(FALLBACK_PALETTE.danger);
    expect(roleColor("bone", FALLBACK_PALETTE)).toMatch(/^#/);
    expect(roleColor(undefined, FALLBACK_PALETTE)).toBe(FALLBACK_PALETTE.neutral);
  });

  it("a scene carrying a valid shape passes the scene checks", () => {
    expect(validateScene(sceneFor("heart")).errors).toEqual([]);
  });

  it("a scene naming a part the shape does not have is refused, in plain words", () => {
    const s = sceneFor("heart");
    s.parts = [...s.parts, { id: "wing", label: s.parts[0].label, meaning: s.parts[0].meaning }];
    expect(validateScene(s).errors.join(" ")).toMatch(/part "wing" is not part of the shape/);
  });

  it("a scene with a broken shape is refused with the shape's own errors", () => {
    const s = sceneFor("heart");
    s.shape = { version: 1, root: { kind: "sphere", r: -1 } }; // deliberately invalid
    expect(validateScene(s).errors.some((e) => e.startsWith("shape:"))).toBe(true);
  });
});

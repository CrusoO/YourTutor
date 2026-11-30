import type * as T from "three";
import { buildShape, type ShapeMesh } from "./shape/mesh";
import type { ColorRole, ShapeNode, ShapeSpec } from "./shape/types";
import { childrenOf } from "./shape/validate";
import type { BuiltObject, Palette } from "./three-build";

/**
 * Turns a shape (the data-only object description in ./shape) into the same BuiltObject the viewer already uses for library
 * objects, so dragging, pins, the guide spark, tap-to-ask and the grow-in all work unchanged. Each named part becomes its own
 * mesh group; triangles that belong to no named part go in the always-visible base.
 */
const EXTRA_ROLES: Record<"bone" | "tissue", string> = { bone: "#e8dfcc", tissue: "#e58f8f" };

export function roleColor(role: ColorRole | undefined, palette: Palette): string {
  if (!role) return palette.neutral;
  if (role === "bone" || role === "tissue") return EXTRA_ROLES[role];
  return palette[role];
}

/** The colour role of each named part: the first role found on a node carrying that part id. */
export function partRoles(spec: ShapeSpec): Map<string, ColorRole | undefined> {
  const out = new Map<string, ColorRole | undefined>();
  const walk = (n: ShapeNode) => {
    if (n.part && !out.has(n.part)) out.set(n.part, n.colorRole);
    else if (n.part && out.get(n.part) === undefined && n.colorRole) out.set(n.part, n.colorRole);
    for (const c of childrenOf(n)) walk(c);
  };
  walk(spec.root);
  return out;
}

function materialFor(three: typeof T, color: string, planes: T.Plane[], role: ColorRole | undefined): T.MeshStandardMaterial {
  const c = new three.Color(color);
  const glassy = role === "glass";
  const m = new three.MeshPhysicalMaterial({
    color: c,
    roughness: role === "metal" ? 0.3 : 0.5,
    metalness: role === "metal" ? 0.85 : 0.06,
    clearcoat: role === "metal" || glassy ? 0 : 0.25, // a soft sheen under the studio light
    clearcoatRoughness: 0.4,
    transparent: glassy,
    opacity: glassy ? 0.45 : 1,
    side: three.DoubleSide, // a cut-open object shows its inside
    depthWrite: !glassy,
    clippingPlanes: planes,
  });
  m.userData.baseEmissive = m.emissive.getHex();
  m.userData.baseEmissiveIntensity = m.emissiveIntensity;
  return m;
}

/** Splits a built mesh into one geometry per part (and one for triangles with no part), sharing the vertex buffers. */
export function splitByPart(three: typeof T, mesh: ShapeMesh): { base: T.BufferGeometry | null; parts: Map<number, T.BufferGeometry> } {
  const positions = new three.BufferAttribute(mesh.positions, 3);
  const normals = new three.BufferAttribute(mesh.normals, 3);
  const buckets = new Map<number, number[]>();
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const a = mesh.indices[t];
    const b = mesh.indices[t + 1];
    const c = mesh.indices[t + 2];
    // the owner is the part most of the corners agree on (the first corner if all three differ)
    const pa = mesh.partIds[a];
    const pb = mesh.partIds[b];
    const pc = mesh.partIds[c];
    const owner = pb === pc ? pb : pa;
    const list = buckets.get(owner) ?? [];
    list.push(a, b, c);
    buckets.set(owner, list);
  }
  const make = (idx: number[]) => {
    const g = new three.BufferGeometry();
    g.setAttribute("position", positions);
    g.setAttribute("normal", normals);
    g.setIndex(idx);
    return g;
  };
  const parts = new Map<number, T.BufferGeometry>();
  let base: T.BufferGeometry | null = null;
  for (const [owner, idx] of buckets) {
    if (owner < 0) base = make(idx);
    else parts.set(owner, make(idx));
  }
  return { base, parts };
}

export function buildShapeObject(three: typeof T, spec: ShapeSpec, palette: Palette, resolution = 56): BuiltObject {
  const whole = buildShape(spec, { resolution });
  const planes: T.Plane[] = [];
  // "cut it open" removes everything beyond the middle along x; the near side stays
  const cutPlane = new three.Plane(new three.Vector3(-1, 0, 0), 0);
  const root = new three.Group();
  const baseGroup = new three.Group();
  const roles = partRoles(spec);
  // parts of the surface that belong to no named part stay in the always-visible base
  const { base } = splitByPart(three, whole);
  if (base) baseGroup.add(new three.Mesh(base, materialFor(three, palette.neutral, planes, "neutral")));
  root.add(baseGroup);
  const parts = new Map<string, { group: T.Group; anchor: T.Vector3 }>();
  whole.parts.forEach((id, i) => {
    // each part is its own smooth surface, built on the same grid as the whole, so it looks right while the others are still hidden
    const piece = buildShape(spec, { resolution, isolate: id, frame: whole.frame });
    const group = new three.Group();
    if (piece.indices.length) {
      const g = new three.BufferGeometry();
      g.setAttribute("position", new three.BufferAttribute(piece.positions, 3));
      g.setAttribute("normal", new three.BufferAttribute(piece.normals, 3));
      g.setIndex(new three.BufferAttribute(piece.indices, 1));
      const role = roles.get(id);
      const m = new three.Mesh(g, materialFor(three, roleColor(role, palette), planes, role));
      m.userData.partId = id;
      group.add(m);
    }
    root.add(group);
    const a = piece.anchors[i] ?? whole.anchors[i];
    parts.set(id, { group, anchor: a ? new three.Vector3(a[0], a[1], a[2]) : new three.Vector3() });
  });
  return { root, base: baseGroup, parts, cutPlane, planes };
}

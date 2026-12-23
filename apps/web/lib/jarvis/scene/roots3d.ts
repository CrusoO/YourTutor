import type * as T from "three";
import { tube } from "./heart3d";
import { growTree, type Branch, type V3 } from "./kit/tree";
import type { BuiltObject, Palette } from "./three-build";

/**
 * The root system of a plant, grown by the kit's branching rule (scene/kit/tree.ts): one main root going down, side roots branching off
 * it, fine root hairs on the side-root tips, and a cap that protects the growing tip. Deterministic; nothing a model writes becomes geometry.
 * Parts: primary-root, lateral-roots, root-hairs, root-cap.
 */
export const ROOT_PARTS = ["primary-root", "lateral-roots", "root-hairs", "root-cap"] as const;

/** Where the main root runs: top (soil level) to tip. */
const TOP = 1.7, TIP = -1.7;
const LATERAL_AT = [1.3, 1.0, 0.7, 0.4, 0.1, -0.2, -0.5, -0.85];
/** Levels of branching on each side root; hairs grow on the tips of the last level. */
export const LATERAL_DEPTH = 2;

export function rootLaterals(): Branch[] {
  return LATERAL_AT.flatMap((y, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const along = (TOP - y) / (TOP - TIP);
    return growTree({
      seed: 11 + i,
      start: [0.02 * Math.sin(along * 3), y, 0],
      dir: [side, -0.55, 0.25 * (i % 3 - 1)],
      length: 0.95 - 0.5 * along,
      radius: 0.065,
      depth: LATERAL_DEPTH,
      children: 2,
      spread: 0.65,
      shrink: 0.62,
      taper: 0.72,
    });
  });
}

export function buildRoots(three: typeof T, _palette: Palette): BuiltObject {
  const planes: T.Plane[] = [];
  const mat = (o: T.MeshPhysicalMaterialParameters): T.MeshPhysicalMaterial => {
    const m = new three.MeshPhysicalMaterial({ clippingPlanes: planes, roughness: 0.7, clearcoat: 0.1, ...o });
    m.userData.baseEmissive = m.emissive.getHex();
    m.userData.baseEmissiveIntensity = m.emissiveIntensity;
    return m;
  };
  const root = new three.Group();
  const base = new three.Group();
  root.add(base);
  const parts = new Map<string, { group: T.Group; anchor: T.Vector3 }>();
  const part = (id: string, anchor: V3, meshes: T.Mesh[]) => {
    const group = new three.Group();
    for (const m of meshes) {
      m.userData.partId = id;
      group.add(m);
    }
    root.add(group);
    parts.set(id, { group, anchor: new three.Vector3(...anchor) });
  };
  /** A tapering rod from one point to another. */
  const rod = (b: Pick<Branch, "from" | "to" | "r0" | "r1">, m: T.Material, sides = 10) => {
    const a = new three.Vector3(...b.from), z = new three.Vector3(...b.to);
    const len = a.distanceTo(z);
    const mesh = new three.Mesh(new three.CylinderGeometry(b.r1, b.r0, len, sides, 1), m);
    mesh.position.copy(a.clone().add(z).multiplyScalar(0.5));
    mesh.quaternion.setFromUnitVectors(new three.Vector3(0, 1, 0), z.clone().sub(a).normalize());
    return mesh;
  };

  const tan = mat({ color: "#C9A27A" });
  const pale = mat({ color: "#E7D3B3" });

  // the main root: a gently bending tube, thick at the top and thin at the tip
  const bend = (t: number): V3 => [0.02 * Math.sin(t * 3), TOP + (TIP + 0.12 - TOP) * t, 0];
  const mainPts = [0, 0.25, 0.5, 0.75, 1].map(bend);
  part("primary-root", [0.02, 1.25, 0.1], [new three.Mesh(tube(three, mainPts, 0.11), tan)]);

  // side roots, grown by the kit
  const laterals = rootLaterals();
  // label spots, spread out so the names never sit on top of each other: side roots on the left, hairs on the right and low
  const firsts = laterals.filter((b) => b.depth === 0);
  const sideAnchor: V3 = [...firsts[3].to] as V3;
  const hairTip = laterals.filter((b) => b.depth === LATERAL_DEPTH && b.from[1] < firsts[6].from[1] + 0.05 && b.to[0] > 0).sort((a, b) => b.to[0] - a.to[0])[0];
  const hairAnchor: V3 = [...hairTip.to] as V3;
  part("lateral-roots", sideAnchor, laterals.map((b) => rod(b, tan)));

  // root hairs: a few fine threads from each side-root tip
  const hairs: T.Mesh[] = [];
  for (const b of laterals.filter((x) => x.depth === LATERAL_DEPTH)) {
    const d = new three.Vector3(...b.to).sub(new three.Vector3(...b.from)).normalize();
    for (let k = 0; k < 7; k++) {
      const turn = (k / 7) * Math.PI * 2;
      const dir = d.clone().add(new three.Vector3(Math.cos(turn) * 0.9, Math.sin(turn) * 0.9, Math.sin(turn * 2) * 0.6)).normalize();
      const from: V3 = [b.to[0] - d.x * 0.06, b.to[1] - d.y * 0.06, b.to[2] - d.z * 0.06];
      hairs.push(rod({ from, to: [from[0] + dir.x * 0.2, from[1] + dir.y * 0.2, from[2] + dir.z * 0.2], r0: 0.012, r1: 0.004 }, pale, 5));
    }
  }
  part("root-hairs", hairAnchor, hairs);

  // the cap: a rounded hood over the growing tip
  const cap = new three.Mesh(new three.SphereGeometry(0.17, 24, 16), mat({ color: "#8E6B4A" }));
  const tip = bend(1);
  cap.scale.set(1, 1.35, 1);
  cap.position.set(tip[0], tip[1] - 0.12, 0);
  part("root-cap", [0.05, tip[1] - 0.2, 0.2], [cap]);

  const cutPlane = new three.Plane(new three.Vector3(0, 0, -1), 99);
  return { root, base, parts, cutPlane, planes };
}

import type * as T from "three";
import { blob, bumpTexture, tube } from "./heart3d";
import { growTree, type Branch } from "./kit/tree";
import type { BuiltObject, Palette } from "./three-build";

/**
 * Realistic lungs built from maths: two lumpy lungs (the right one a little larger, as in the body), the windpipe that splits into two
 * main airways with smaller branches, and the diaphragm below. Same rules as the heart: deterministic, tagged parts, no model geometry.
 * Parts: trachea (windpipe and airways), right-lung, left-lung, diaphragm.
 */
export const LUNG_PARTS = ["trachea", "right-lung", "left-lung", "diaphragm"] as const;

const mid = (b: Branch): [number, number, number] => [(b.from[0] + b.to[0]) / 2, (b.from[1] + b.to[1]) / 2, (b.from[2] + b.to[2]) / 2];

/** The smaller airways of each lung, grown from the end of its main airway by the kit's rule: deterministic, thinning, kept inside the lung. */
export function lungBranches(): Branch[] {
  return ([-1, 1] as const).flatMap((side) =>
    growTree({ seed: side > 0 ? 31 : 17, start: [side * 0.62, 0.78, 0.05], dir: [side * 0.45, -1, 0.05], length: 0.6, radius: 0.06, depth: 2, children: 2, spread: 0.55, shrink: 0.72, taper: 0.75 }),
  );
}

export function buildLungs(three: typeof T, _palette: Palette): BuiltObject {
  const planes: T.Plane[] = [];
  const bump = bumpTexture(three);
  const mat = (o: T.MeshPhysicalMaterialParameters): T.MeshPhysicalMaterial => {
    const m = new three.MeshPhysicalMaterial({ clippingPlanes: planes, clearcoat: 0.35, clearcoatRoughness: 0.4, roughness: 0.5, ...o });
    m.userData.baseEmissive = m.emissive.getHex();
    m.userData.baseEmissiveIntensity = m.emissiveIntensity;
    return m;
  };
  const surface: T.MeshPhysicalMaterialParameters = { vertexColors: true, ...(bump ? { bumpMap: bump, bumpScale: 1.2 } : {}) };
  const root = new three.Group();
  const base = new three.Group();
  root.add(base);
  const parts = new Map<string, { group: T.Group; anchor: T.Vector3 }>();
  const part = (id: string, anchor: [number, number, number], meshes: T.Mesh[]) => {
    const group = new three.Group();
    for (const m of meshes) {
      m.userData.partId = id;
      group.add(m);
    }
    root.add(group);
    parts.set(id, { group, anchor: new three.Vector3(...anchor) });
  };

  // each lung: a lumpy, slightly flattened ellipsoid, narrower at the top, with the inner (heart) side flatter
  const lung = (sign: 1 | -1, rx: number, seed: number) => {
    const m = new three.Mesh(blob(three, rx, 1.12, 0.62, sign > 0 ? "#D98E96" : "#D58A93", seed), mat(surface));
    m.position.set(sign * 0.82, 0.05, 0.05);
    m.scale.set(1, 1, 1);
    return m;
  };
  part("right-lung", [-1.05, 0.2, 0.45], [lung(-1, 0.72, 2.2)]);
  part("left-lung", [1.0, 0.2, 0.45], [lung(1, 0.62, 5.1)]);

  // the windpipe and its branches (pale cartilage rings are suggested by a ribbed tube)
  const airMat = () => mat({ color: "#E6D2BF", roughness: 0.45, clearcoat: 0.5 });
  const pipe = (pts: Array<[number, number, number]>, r: number) => new three.Mesh(tube(three, pts, r), airMat());
  const airways: T.Mesh[] = [
    // the windpipe and the two main airways are placed by hand (anatomy); everything smaller is grown by the branching kit
    pipe([[0, 2.35, 0], [0, 1.9, 0], [0, 1.35, 0]], 0.14),
    pipe([[0, 1.35, 0], [-0.3, 1.1, 0.02], [-0.62, 0.78, 0.05]], 0.095),
    pipe([[0, 1.35, 0], [0.3, 1.1, 0.02], [0.62, 0.78, 0.05]], 0.095),
    ...lungBranches().map((br) => pipe([br.from, mid(br), br.to], (br.r0 + br.r1) / 2)),
  ];
  part("trachea", [0, 1.9, 0.12], airways);

  // the diaphragm: a muscle dome under the lungs, drawn flat and wide
  const dia = new three.Mesh(new three.SphereGeometry(1, 48, 24), mat({ color: "#B5605F", roughness: 0.55, clearcoat: 0.25 }));
  dia.scale.set(1.9, 0.38, 0.95);
  dia.position.set(0, -1.28, 0.05);
  part("diaphragm", [0, -1.1, 0.5], [dia]);

  const cutPlane = new three.Plane(new three.Vector3(0, 0, -1), 99); // nothing to cut: shown whole
  return { root, base, parts, cutPlane, planes };
}

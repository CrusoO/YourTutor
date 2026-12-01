import type * as T from "three";
import { kit } from "./cells3d";
import type { BuiltObject, Palette } from "./three-build";

/**
 * Molecules built from a table of atoms and bonds. Each molecule is a short table: which atoms, where they sit (worked out from the usual
 * bond lengths and angles, in angstroms), and which atoms are joined by a single, double or triple bond. One builder draws any table the
 * same way: a ball for each atom (the colours chemists use: hydrogen white, carbon dark grey, nitrogen blue, oxygen red) and a stick for each
 * bond (a double bond is two sticks side by side). The parts are the elements plus the bonds. Nothing here is a model's guess: the positions
 * come from the numbers below, and a test measures the angles on the finished mesh.
 */
type V3 = [number, number, number];
type Element = "H" | "C" | "N" | "O";

export interface MolAtom { el: Element; at: V3 }
export interface MolBond { a: number; b: number; order: 1 | 2 | 3 }
export interface MolDef { id: string; atoms: MolAtom[]; bonds: MolBond[]; view: [number, number] }

const ELEMENT: Record<Element, { part: string; radius: number; colour: string }> = {
  H: { part: "hydrogen", radius: 0.3, colour: "#C9D1DC" }, // pale grey-blue: pure white would blow out under the lights
  C: { part: "carbon", radius: 0.46, colour: "#3C3C3C" },
  N: { part: "nitrogen", radius: 0.43, colour: "#3050F8" },
  O: { part: "oxygen", radius: 0.41, colour: "#E8252A" },
};

const rad = (d: number) => (d * Math.PI) / 180;
const round = (n: number) => Math.round(n * 1e4) / 1e4;
const unit = (v: V3): V3 => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const scale = (v: V3, k: number): V3 => [round(v[0] * k), round(v[1] * k), round(v[2] * k)];

/** The usual bond lengths (angstroms) and angles (degrees) these molecules are drawn from. */
const FACTS = {
  OH: 0.96, HOH: 104.5, // water
  CO: 1.16, // carbon dioxide: the two C=O bonds, in a straight line
  CH: 1.09, // methane: the four H point to the corners of a tetrahedron (109.5 degrees apart)
  NH: 1.01, HNH: 106.7, // ammonia: a shallow pyramid
  OO: 1.21, // oxygen gas: a double bond
  HH: 0.74, // hydrogen gas
} as const;

function water(): MolDef {
  const half = rad(FACTS.HOH / 2);
  const h = (s: 1 | -1): V3 => [round(s * FACTS.OH * Math.sin(half)), round(-FACTS.OH * Math.cos(half)), 0];
  return { id: "water-molecule", view: [-18, 10], atoms: [{ el: "O", at: [0, 0, 0] }, { el: "H", at: h(1) }, { el: "H", at: h(-1) }], bonds: [{ a: 0, b: 1, order: 1 }, { a: 0, b: 2, order: 1 }] };
}

function carbonDioxide(): MolDef {
  return { id: "carbon-dioxide", view: [-18, 10], atoms: [{ el: "C", at: [0, 0, 0] }, { el: "O", at: [FACTS.CO, 0, 0] }, { el: "O", at: [-FACTS.CO, 0, 0] }], bonds: [{ a: 0, b: 1, order: 2 }, { a: 0, b: 2, order: 2 }] };
}

function methane(): MolDef {
  const dirs: V3[] = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
  return {
    id: "methane",
    view: [-25, 18],
    atoms: [{ el: "C", at: [0, 0, 0] }, ...dirs.map((d) => ({ el: "H" as const, at: scale(unit(d), FACTS.CH) }))],
    bonds: [1, 2, 3, 4].map((b) => ({ a: 0, b, order: 1 as const })),
  };
}

function ammonia(): MolDef {
  // three hydrogens below the nitrogen, equally spaced round the vertical axis; cos(HNH) = (3 cos^2(t) - 1) / 2 gives the angle t from the axis
  const cosT = Math.sqrt((2 * Math.cos(rad(FACTS.HNH)) + 1) / 3);
  const t = Math.acos(cosT);
  const h = (i: number): V3 => [round(FACTS.NH * Math.sin(t) * Math.cos(rad(120 * i))), round(-FACTS.NH * cosT), round(FACTS.NH * Math.sin(t) * Math.sin(rad(120 * i)))];
  return { id: "ammonia", view: [-25, 14], atoms: [{ el: "N", at: [0, 0, 0] }, { el: "H", at: h(0) }, { el: "H", at: h(1) }, { el: "H", at: h(2) }], bonds: [1, 2, 3].map((b) => ({ a: 0, b, order: 1 as const })) };
}

function oxygenGas(): MolDef {
  return { id: "oxygen-molecule", view: [-18, 10], atoms: [{ el: "O", at: [-FACTS.OO / 2, 0, 0] }, { el: "O", at: [FACTS.OO / 2, 0, 0] }], bonds: [{ a: 0, b: 1, order: 2 }] };
}

function hydrogenGas(): MolDef {
  return { id: "hydrogen-molecule", view: [-18, 10], atoms: [{ el: "H", at: [-FACTS.HH / 2, 0, 0] }, { el: "H", at: [FACTS.HH / 2, 0, 0] }], bonds: [{ a: 0, b: 1, order: 1 }] };
}

export const MOLECULES: MolDef[] = [water(), carbonDioxide(), methane(), ammonia(), oxygenGas(), hydrogenGas()];

/** The parts of a molecule: each element in the order it first appears, then the bonds. */
export const partsOf = (m: MolDef): string[] => [...new Set(m.atoms.map((a) => ELEMENT[a.el].part)), "bonds"];
export const moleculeById = (id: string): MolDef | undefined => MOLECULES.find((m) => m.id === id);

export function buildMolecule(three: typeof T, def: MolDef, _palette: Palette): BuiltObject {
  const k = kit(three);
  const base = new three.Group();
  k.root.add(base);

  const parts = new Map<string, { atoms: T.Object3D[]; first: V3 }>();
  for (const a of def.atoms) {
    const e = ELEMENT[a.el];
    const entry = parts.get(e.part) ?? { atoms: [], first: a.at };
    entry.atoms.push(k.ell([e.radius, e.radius, e.radius], a.at, k.glossy(e.colour, { roughness: 0.3, clearcoat: 0.7 })));
    parts.set(e.part, entry);
  }
  for (const [id, entry] of parts) {
    // the label and any flow point at the first atom of the kind, a real atom (the average of the atoms can sit on a different one)
    k.put(id, entry.first, entry.atoms);
  }

  // a stick between two atom centres; a double or triple bond is two or three thinner sticks side by side
  const bondMat = k.glossy("#C9CED6", { roughness: 0.35, clearcoat: 0.5, metalness: 0.2 });
  const sticks: T.Object3D[] = [];
  let firstBond: V3 = [0, 0, 0];
  for (const b of def.bonds) {
    const p = new three.Vector3(...def.atoms[b.a].at);
    const q = new three.Vector3(...def.atoms[b.b].at);
    const dir = q.clone().sub(p);
    const len = dir.length();
    dir.normalize();
    const side = new three.Vector3().crossVectors(dir, Math.abs(dir.z) < 0.9 ? new three.Vector3(0, 0, 1) : new three.Vector3(1, 0, 0)).normalize();
    const radius = b.order === 1 ? 0.085 : b.order === 2 ? 0.06 : 0.05;
    const gap = b.order === 2 ? 0.1 : 0.13;
    for (let i = 0; i < b.order; i++) {
      const off = side.clone().multiplyScalar((i - (b.order - 1) / 2) * gap * 2);
      const stick = new three.Mesh(new three.CylinderGeometry(radius, radius, len, 18), bondMat);
      stick.position.copy(p.clone().add(q).multiplyScalar(0.5).add(off));
      stick.quaternion.setFromUnitVectors(new three.Vector3(0, 1, 0), dir);
      sticks.push(stick);
    }
    if (sticks.length === b.order) firstBond = [round((p.x + q.x) / 2), round((p.y + q.y) / 2), round((p.z + q.z) / 2)];
  }
  k.put("bonds", firstBond, sticks);

  const cutPlane = new three.Plane(new three.Vector3(0, 0, -1), 99); // shown whole
  return { root: k.root, base, parts: k.parts, cutPlane, planes: k.planes };
}

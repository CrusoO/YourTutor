/**
 * The 3D part library: objects built ONLY from simple shapes (box, cylinder, sphere, cone, torus) in named parts. Authors place
 * shapes by hand here; nothing a model writes ever becomes geometry. Every object also has a flat fallback (the same parts as a
 * labelled diagram), so devices without WebGL still see something useful.
 *
 * Units are arbitrary; the camera frames whatever the shapes occupy. Angles are degrees.
 */
import { MORE_OBJECTS } from "./objects-more";

export type PrimKind = "box" | "cylinder" | "sphere" | "cone" | "torus";
export type Tone = "accent" | "warning" | "teal" | "info" | "danger" | "neutral" | "metal" | "glass";
type V3 = [number, number, number];

export interface Prim {
  kind: PrimKind;
  at: V3;
  /** box: width, height, depth. cylinder and cone: radius, height. sphere: radius on x, y, z (so it can be an ellipsoid). torus: ring radius, tube radius. */
  size: number[];
  rot?: V3;
  tone: Tone;
  opacity?: number;
  /** Glows a little, for something hot or lit. */
  glow?: boolean;
  /** Sphere only: degrees of a wedge taken out, so nested spheres show their layers. */
  wedge?: number;
}

export interface ObjectPart {
  id: string;
  prims: Prim[];
  /** Where the label pin and the guide spark point. */
  anchor: V3;
}

export interface ObjectDef {
  id: string;
  /** Always visible; not a named part (a base plate, a stand). */
  base: Prim[];
  parts: ObjectPart[];
  /** The plane that "cut it open" removes everything beyond: axis, and the position along it. */
  cut: { axis: "x" | "y" | "z"; at: number };
  /** Starting turn of the object, in degrees (yaw, pitch). */
  view: [number, number];
}

const P = (kind: PrimKind, at: V3, size: number[], tone: Tone, extra: Partial<Prim> = {}): Prim => ({ kind, at, size, tone, ...extra });

const circuit: ObjectDef = {
  id: "circuit",
  cut: { axis: "z", at: 99 }, // nothing to cut open: a circuit is already open
  view: [-28, 22],
  base: [P("box", [0, -0.1, 0], [7, 0.2, 4], "neutral")],
  parts: [
    {
      id: "battery",
      anchor: [-2.4, 1.2, 0],
      prims: [
        P("cylinder", [-2.4, 0.55, 0], [0.5, 1.5], "warning", { rot: [90, 0, 0] }),
        P("cylinder", [-2.4, 0.55, 0.85], [0.2, 0.2], "metal", { rot: [90, 0, 0] }),
        P("cylinder", [-2.4, 0.55, -0.8], [0.34, 0.12], "metal", { rot: [90, 0, 0] }),
      ],
    },
    {
      id: "wires",
      anchor: [0, 0.75, -0.85],
      prims: [
        P("box", [0, 0.55, -0.85], [4.8, 0.1, 0.1], "danger"),
        P("box", [-1.5, 0.55, 0.85], [1.8, 0.1, 0.1], "danger"),
        P("box", [1.5, 0.55, 0.85], [1.8, 0.1, 0.1], "danger"),
        P("box", [2.4, 0.55, -0.55], [0.1, 0.1, 0.6], "danger"),
        P("box", [2.4, 0.55, 0.55], [0.1, 0.1, 0.6], "danger"),
      ],
    },
    {
      id: "switch",
      anchor: [0, 0.95, 0.85],
      prims: [
        P("box", [0, 0.15, 0.85], [1.0, 0.3, 0.5], "neutral"),
        P("cylinder", [-0.45, 0.4, 0.85], [0.09, 0.2], "metal"),
        P("cylinder", [0.45, 0.4, 0.85], [0.09, 0.2], "metal"),
        P("box", [-0.05, 0.75, 0.85], [1.0, 0.07, 0.12], "accent", { rot: [0, 0, 35] }),
      ],
    },
    {
      id: "bulb",
      anchor: [2.4, 1.9, 0],
      prims: [
        P("cylinder", [2.4, 0.4, 0], [0.32, 0.5], "metal"),
        P("sphere", [2.4, 1.15, 0], [0.62, 0.7, 0.62], "glass", { opacity: 0.45, glow: true }),
        P("torus", [2.4, 1.0, 0], [0.22, 0.03], "warning", { glow: true, rot: [90, 0, 0] }),
      ],
    },
  ],
};

const plantCell: ObjectDef = {
  id: "plantcell",
  cut: { axis: "z", at: 0.3 },
  view: [-30, 20],
  base: [],
  parts: [
    {
      id: "wall",
      anchor: [2.1, 1.3, 1.5],
      prims: [P("box", [0, 0, 0], [4.4, 2.8, 3.2], "teal", { opacity: 0.2 })],
    },
    {
      id: "membrane",
      anchor: [-2.0, -1.2, 1.4],
      prims: [P("box", [0, 0, 0], [4.1, 2.5, 2.9], "info", { opacity: 0.16 })],
    },
    {
      id: "vacuole",
      anchor: [1.0, 0.9, 0.6],
      prims: [P("sphere", [0.9, 0, 0], [1.0, 0.85, 0.85], "info", { opacity: 0.42 })],
    },
    {
      id: "nucleus",
      anchor: [-1.1, 1.0, 0.6],
      prims: [P("sphere", [-1.1, 0.2, 0.1], [0.55, 0.55, 0.55], "accent"), P("sphere", [-1.1, 0.2, 0.1], [0.2, 0.2, 0.2], "warning")],
    },
    {
      id: "chloroplast",
      anchor: [-0.1, -0.95, 0.9],
      prims: [
        P("sphere", [-0.4, -0.7, 0.7], [0.42, 0.22, 0.28], "teal"),
        P("sphere", [0.5, -0.85, -0.4], [0.42, 0.22, 0.28], "teal"),
        P("sphere", [-1.5, -0.8, -0.5], [0.42, 0.22, 0.28], "teal"),
      ],
    },
    {
      id: "mito",
      anchor: [-1.6, 0.2, 0.9],
      prims: [P("sphere", [-1.5, -0.1, 0.9], [0.32, 0.17, 0.17], "warning", { rot: [0, 0, 20] }), P("sphere", [0.6, 0.85, -0.7], [0.32, 0.17, 0.17], "warning", { rot: [0, 0, -30] })],
    },
  ],
};

const jetEngine: ObjectDef = {
  id: "jetengine",
  cut: { axis: "z", at: 0 },
  view: [-35, 18],
  base: [P("cylinder", [0, 0, 0], [0.2, 6.2], "metal", { rot: [0, 0, 90] })],
  parts: [
    {
      id: "fan",
      anchor: [-2.7, 1.25, 0],
      prims: [
        P("cylinder", [-2.7, 0, 0], [1.05, 0.14], "info", { rot: [0, 0, 90] }),
        ...[0, 45, 90, 135].map((a) => P("box", [-2.7, 0, 0], [0.12, 2.0, 0.22], "info", { rot: [a, 0, 0] })),
      ],
    },
    {
      id: "compressor",
      anchor: [-1.25, -1.15, 0],
      prims: [-1.9, -1.4, -0.9].map((x, i) => P("cylinder", [x, 0, 0], [0.9 - i * 0.1, 0.2], "teal", { rot: [0, 0, 90] })),
    },
    {
      id: "combustor",
      anchor: [0, 1.15, 0],
      prims: [P("cylinder", [0, 0, 0], [0.8, 1.3], "danger", { rot: [0, 0, 90], glow: true, opacity: 0.85 })],
    },
    {
      id: "turbine",
      anchor: [1.35, -1.1, 0],
      prims: [1.1, 1.6].map((x) => P("cylinder", [x, 0, 0], [0.75, 0.2], "warning", { rot: [0, 0, 90] })),
    },
    {
      id: "nozzle",
      anchor: [2.95, 1.0, 0],
      prims: [P("cone", [2.95, 0, 0], [1.0, 1.0], "metal", { rot: [0, 0, 90] }), P("torus", [3.35, 0, 0], [0.62, 0.05], "neutral", { rot: [0, 90, 0] })],
    },
    {
      id: "casing",
      anchor: [-0.3, 1.45, 0],
      prims: [P("cylinder", [-0.1, 0, 0], [1.12, 6.0], "neutral", { rot: [0, 0, 90], opacity: 0.18 })],
    },
  ],
};

export const OBJECTS: Record<string, ObjectDef> = { circuit, plantcell: plantCell, jetengine: jetEngine, ...MORE_OBJECTS };

export function objectById(id: string): ObjectDef | undefined {
  return OBJECTS[id];
}

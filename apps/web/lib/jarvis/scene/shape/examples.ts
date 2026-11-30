import type { ShapeNode, ShapeSpec } from "./types";

/**
 * Eight hand-written shapes. They are test fixtures (each must pass validate and check) and they are also the documentation: a
 * model can be shown these to learn the language. Units are arbitrary; the builder rescales to fit.
 */
export interface ShapeExample {
  id: string;
  /** One plain sentence about what the example shows off. */
  note: string;
  spec: ShapeSpec;
}

/** A tube rotated round the y axis; helper for repeated pieces. */
const around = (deg: number, child: ShapeNode): ShapeNode => ({ kind: "rotate", deg: [0, deg, 0], child });

const heart: ShapeSpec = {
  version: 1,
  name: "Heart-like organ",
  root: {
    kind: "smoothUnion",
    k: 0.3,
    children: [
      { kind: "move", by: [0.35, -0.2, 0], child: { kind: "ellipsoid", radii: [1.0, 1.35, 0.95], part: "left-ventricle", colorRole: "danger" } },
      { kind: "move", by: [-0.55, -0.1, 0.15], child: { kind: "ellipsoid", radii: [0.85, 1.15, 0.8], part: "right-ventricle", colorRole: "info" } },
      { kind: "move", by: [0.55, 0.95, -0.3], child: { kind: "sphere", r: 0.5, part: "left-atrium", colorRole: "tissue" } },
      { kind: "move", by: [-0.7, 0.85, -0.2], child: { kind: "sphere", r: 0.5, part: "right-atrium", colorRole: "tissue" } },
      {
        kind: "sweep",
        part: "aorta",
        colorRole: "warning",
        points: [[0.1, 0.6, 0, 0.3], [0.1, 1.5, 0, 0.26], [-0.25, 2.0, 0, 0.22], [-0.7, 2.0, 0, 0.2]],
      },
    ],
  },
};

const bottle: ShapeSpec = {
  version: 1,
  name: "Bottle",
  root: {
    kind: "union",
    children: [
      {
        kind: "subtract",
        part: "body",
        colorRole: "glass",
        base: {
          kind: "lathe",
          profile: [[0, -1.5], [0.8, -1.5], [0.9, -1.3], [0.9, 0.4], [0.5, 0.9], [0.4, 1.15], [0.4, 1.75], [0, 1.75]],
        },
        // the hollow inside, open at the neck
        cut: {
          kind: "lathe",
          profile: [[0, -1.25], [0.65, -1.25], [0.72, -1.1], [0.72, 0.35], [0.35, 0.85], [0.16, 1.1], [0.16, 2.0], [0, 2.0]],
        },
      },
      { kind: "move", by: [0, 1.95, 0], child: { kind: "cylinder", r: 0.5, h: 0.4, part: "cap", colorRole: "accent" } },
    ],
  },
};

const branch: ShapeSpec = {
  version: 1,
  name: "Blood vessel Y-branch",
  root: {
    kind: "smoothUnion",
    k: 0.25,
    children: [
      { kind: "sweep", part: "trunk", colorRole: "danger", points: [[0, -1.8, 0, 0.38], [0, -0.7, 0, 0.36], [0, 0, 0, 0.34]] },
      { kind: "sweep", part: "left-branch", colorRole: "danger", points: [[0, -0.1, 0, 0.3], [0.5, 0.5, 0, 0.26], [1.0, 1.3, 0, 0.22], [1.3, 2.0, 0, 0.18]] },
      { kind: "sweep", part: "right-branch", colorRole: "info", points: [[0, -0.1, 0, 0.3], [-0.5, 0.5, 0.1, 0.25], [-0.9, 1.2, 0.2, 0.2], [-1.0, 1.9, 0.3, 0.16]] },
    ],
  },
};

const cell: ShapeSpec = {
  version: 1,
  name: "Cell with a nucleus",
  root: {
    kind: "smoothUnion",
    k: 0.2,
    children: [
      {
        kind: "subtract",
        part: "membrane",
        colorRole: "tissue",
        base: { kind: "ellipsoid", radii: [1.7, 1.35, 1.35] },
        // a round dent cut into one side, so the nucleus can be seen
        cut: { kind: "move", by: [0.95, 0.5, 0.85], child: { kind: "sphere", r: 0.95 } },
      },
      { kind: "move", by: [0.6, 0.3, 0.5], child: { kind: "sphere", r: 0.6, part: "nucleus", colorRole: "accent" } },
    ],
  },
};

const rocket: ShapeSpec = {
  version: 1,
  name: "Rocket",
  root: {
    kind: "union",
    children: [
      { kind: "cylinder", r: 0.5, h: 2.4, part: "body", colorRole: "neutral" },
      { kind: "move", by: [0, 1.65, 0], child: { kind: "cone", r: 0.5, h: 1.1, part: "nose", colorRole: "danger" } },
      { kind: "move", by: [0, -1.4, 0], child: { kind: "cone", r: 0.36, h: 0.5, part: "engine", colorRole: "metal" } },
      ...[0, 120, 240].map((a) =>
        around(a, { kind: "move", by: [0.6, -0.8, 0], child: { kind: "box", size: [0.8, 0.9, 0.2], part: "fins", colorRole: "accent" } }),
      ),
    ],
  },
};

const tooth: ShapeSpec = {
  version: 1,
  name: "Tooth",
  root: {
    kind: "smoothUnion",
    k: 0.3,
    children: [
      {
        kind: "subtract",
        part: "crown",
        colorRole: "bone",
        base: { kind: "move", by: [0, 0.5, 0], child: { kind: "ellipsoid", radii: [0.95, 0.75, 0.85] } },
        cut: { kind: "move", by: [0, 1.25, 0], child: { kind: "sphere", r: 0.3 } },
      },
      { kind: "move", by: [0.45, -0.75, 0], child: { kind: "rotate", deg: [180, 0, 0], child: { kind: "cone", r: 0.32, h: 1.5, part: "root", colorRole: "warning" } } },
      { kind: "move", by: [-0.45, -0.75, 0], child: { kind: "rotate", deg: [180, 0, 0], child: { kind: "cone", r: 0.32, h: 1.5, part: "root", colorRole: "warning" } } },
    ],
  },
};

const lungs: ShapeSpec = {
  version: 1,
  name: "Lung pair",
  expectComponents: 2,
  root: {
    kind: "union",
    children: [
      { kind: "move", by: [1.5, 0, 0], child: { kind: "taper", amount: 0.3, child: { kind: "ellipsoid", radii: [0.8, 1.3, 0.65], part: "left-lung", colorRole: "tissue" } } },
      { kind: "move", by: [-1.5, 0, 0], child: { kind: "taper", amount: 0.3, child: { kind: "ellipsoid", radii: [0.8, 1.3, 0.65], part: "right-lung", colorRole: "info" } } },
    ],
  },
};

const gear: ShapeSpec = {
  version: 1,
  name: "Gear-like ring",
  root: {
    kind: "union",
    children: [
      { kind: "torus", R: 1.2, r: 0.35, part: "ring", colorRole: "metal" },
      ...[0, 45, 90, 135, 180, 225, 270, 315].map((a) =>
        around(a, { kind: "move", by: [1.6, 0, 0], child: { kind: "box", size: [0.3, 0.3, 0.4], part: "teeth", colorRole: "metal" } }),
      ),
      { kind: "box", size: [2.4, 0.2, 0.25], part: "spokes", colorRole: "neutral" },
      { kind: "box", size: [0.25, 0.2, 2.4], part: "spokes", colorRole: "neutral" },
      { kind: "cylinder", r: 0.3, h: 0.35, part: "hub", colorRole: "accent" },
    ],
  },
};

export const SHAPE_EXAMPLES: ShapeExample[] = [
  { id: "heart", note: "Soft organ: ellipsoids and spheres melted together, plus a swept aorta.", spec: heart },
  { id: "bottle", note: "Lathe: an outline spun round the y axis, hollowed with subtract.", spec: bottle },
  { id: "y-branch", note: "Sweep: three tubes of changing radius joined with smoothUnion.", spec: branch },
  { id: "cell", note: "A dent cut with subtract, a nucleus blended in with smoothUnion.", spec: cell },
  { id: "rocket", note: "Hard parts: cylinder, cones and three fins made by rotating one fin.", spec: rocket },
  { id: "tooth", note: "A crown with a pit and two roots, flipped cones blended together.", spec: tooth },
  { id: "lungs", note: "Two separate pieces (expectComponents is 2), each tapered.", spec: lungs },
  { id: "gear", note: "A torus with eight teeth, spokes and a hub.", spec: gear },
];

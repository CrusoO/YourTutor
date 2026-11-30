/**
 * The shape language: a closed, data-only way to describe almost any 3D object as a tree of numbers. A model may write one of
 * these (never code); our own code checks it (validate.ts), measures it (sdf.ts), builds a mesh from it (mesh.ts) and inspects
 * the mesh (check.ts). Nothing here imports three.js or touches the DOM.
 *
 * Units are arbitrary. Angles are degrees. The built mesh is auto-centred and scaled to fit a box from -1 to 1 on its longest side,
 * so the units you pick only matter relative to each other. Every shape sits centred on the origin with y pointing up.
 */
export type Vec3 = [number, number, number];

/** The small closed palette of colour roles. The renderer maps each role to a real colour (and a theme can change it). */
export const COLOR_ROLES = ["accent", "warning", "teal", "info", "danger", "neutral", "metal", "glass", "bone", "tissue"] as const;
export type ColorRole = (typeof COLOR_ROLES)[number];

/** Every kind a node can have. Anything else is rejected. */
export const NODE_KINDS = [
  "sphere", "box", "capsule", "cylinder", "cone", "torus", "ellipsoid",
  "union", "subtract", "intersect", "smoothUnion",
  "move", "rotate", "scale",
  "lathe", "sweep",
  "taper", "bend", "twist",
] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

/** Fields every node may carry. */
interface Common {
  /** A name for this piece of the object, for example "left-ventricle". Lower case letters, digits and dashes. Labels attach to it. */
  part?: string;
  colorRole?: ColorRole;
}

// (a) solid primitives. All are centred on their own origin and stand along the y axis.
export interface SphereNode extends Common { kind: "sphere"; r: number }
/** size is the full width, height and depth. */
export interface BoxNode extends Common { kind: "box"; size: Vec3 }
/** A pill: a straight section of length h along y, with a rounded cap of radius r at each end. */
export interface CapsuleNode extends Common { kind: "capsule"; r: number; h: number }
export interface CylinderNode extends Common { kind: "cylinder"; r: number; h: number }
/** Wide (radius r) at the bottom, a point at the top. */
export interface ConeNode extends Common { kind: "cone"; r: number; h: number }
/** A ring lying flat: R is the ring radius, r the tube radius. */
export interface TorusNode extends Common { kind: "torus"; R: number; r: number }
/** radii is the half-size along x, y and z. */
export interface EllipsoidNode extends Common { kind: "ellipsoid"; radii: Vec3 }

// (b) combining solids
export interface UnionNode extends Common { kind: "union"; children: ShapeNode[] }
/** base with cut carved out of it. */
export interface SubtractNode extends Common { kind: "subtract"; base: ShapeNode; cut: ShapeNode }
export interface IntersectNode extends Common { kind: "intersect"; children: ShapeNode[] }
/** Like union, but the pieces melt together with a soft join. k is how wide the blend is. */
export interface SmoothUnionNode extends Common { kind: "smoothUnion"; k: number; children: ShapeNode[] }

// transforms on any node
export interface MoveNode extends Common { kind: "move"; by: Vec3; child: ShapeNode }
/** Turns about x, then y, then z (degrees). */
export interface RotateNode extends Common { kind: "rotate"; deg: Vec3; child: ShapeNode }
/** One number scales evenly; three numbers scale along x, y, z. */
export interface ScaleNode extends Common { kind: "scale"; by: number | Vec3; child: ShapeNode }

// (c) lathe: a flat outline spun round the y axis
/** profile is a closed outline of [r, y] points (r is distance from the axis, never negative). The last point joins back to the first. */
export interface LatheNode extends Common { kind: "lathe"; profile: [number, number][] }

// (d) sweep: a round tube along a path, with its own radius at each point
/** points are [x, y, z, radius]. The tube is smooth between points. */
export interface SweepNode extends Common { kind: "sweep"; points: [number, number, number, number][] }

// (e) deform wrappers, one amount each
/** Narrows (positive) or widens (negative) the shape towards +y. Per unit of height. */
export interface TaperNode extends Common { kind: "taper"; amount: number; child: ShapeNode }
/** Curves the shape sideways along y. Positive bends towards +x. The number is curvature (1 over the bend radius). */
export interface BendNode extends Common { kind: "bend"; amount: number; child: ShapeNode }
/** Twists the shape about y. Radians per unit of height. */
export interface TwistNode extends Common { kind: "twist"; amount: number; child: ShapeNode }

export type ShapeNode =
  | SphereNode | BoxNode | CapsuleNode | CylinderNode | ConeNode | TorusNode | EllipsoidNode
  | UnionNode | SubtractNode | IntersectNode | SmoothUnionNode
  | MoveNode | RotateNode | ScaleNode
  | LatheNode | SweepNode
  | TaperNode | BendNode | TwistNode;

export interface ShapeSpec {
  version: 1;
  /** A short plain name, only for people. */
  name?: string;
  /** How many separate pieces the finished object should be in. Defaults to 1; a lung pair says 2. */
  expectComponents?: number;
  root: ShapeNode;
}

/** The hard limits. The validator enforces every one, and says which. */
export const SHAPE_LIMITS = {
  maxNodes: 64,
  maxDepth: 8,
  maxChildren: 16,
  maxProfilePoints: 24,
  minProfilePoints: 3,
  maxPathPoints: 24,
  minPathPoints: 2,
  /** Positions and offsets. */
  coord: 20,
  /** Smallest and largest size for any radius, height or width. */
  sizeMin: 0.01,
  sizeMax: 20,
  scaleMin: 0.05,
  scaleMax: 20,
  blendMin: 0.01,
  blendMax: 5,
  taperMax: 0.8,
  bendMax: 2,
  twistMax: 2,
  angleMax: 360,
  maxComponents: 8,
  partIdPattern: /^[a-z][a-z0-9-]{0,31}$/,
} as const;

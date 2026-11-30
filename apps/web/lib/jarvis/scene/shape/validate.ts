import { COLOR_ROLES, NODE_KINDS, SHAPE_LIMITS as L, type NodeKind, type ShapeNode, type ShapeSpec } from "./types";

/**
 * The checker every shape passes before it is built, whoever wrote it. Pure and deterministic. It never fixes anything: it either
 * hands back a clean, normalised copy (only known keys, defaults filled in) or a list of plain-English errors that say exactly
 * where the problem is and what is allowed, so a model can be asked to repair its own output from them.
 */
export interface ShapeCheck {
  ok: boolean;
  errors: string[];
  /** The clean copy. Null when there are errors. */
  spec: ShapeSpec | null;
}

type Obj = Record<string, unknown>;

/** Allowed keys per kind (besides kind, part and colorRole). */
const KEYS: Record<NodeKind, string[]> = {
  sphere: ["r"], box: ["size"], capsule: ["r", "h"], cylinder: ["r", "h"], cone: ["r", "h"], torus: ["R", "r"], ellipsoid: ["radii"],
  union: ["children"], subtract: ["base", "cut"], intersect: ["children"], smoothUnion: ["k", "children"],
  move: ["by", "child"], rotate: ["deg", "child"], scale: ["by", "child"],
  lathe: ["profile"], sweep: ["points"],
  taper: ["amount", "child"], bend: ["amount", "child"], twist: ["amount", "child"],
};

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

class Ctx {
  errors: string[] = [];
  nodes = 0;
  err(path: string, msg: string) {
    if (this.errors.length < 40) this.errors.push(`${path}: ${msg}`);
  }
}

function num(c: Ctx, path: string, v: unknown, min: number, max: number, what: string): number {
  if (typeof v !== "number") {
    c.err(path, `${what} must be a number, but it is ${v === undefined ? "missing" : Array.isArray(v) ? "a list" : typeof v}.`);
    return Math.min(max, Math.max(min, 1));
  }
  if (!Number.isFinite(v)) {
    c.err(path, `${what} must be a finite number (not NaN or Infinity).`);
    return Math.min(max, Math.max(min, 1));
  }
  if (v < min || v > max) {
    c.err(path, `${what} is ${v}, which is outside the allowed range ${min} to ${max}.`);
    return Math.min(max, Math.max(min, v));
  }
  return v;
}

function vec(c: Ctx, path: string, v: unknown, n: number, min: number, max: number, what: string): number[] {
  if (!Array.isArray(v) || v.length !== n) {
    c.err(path, `${what} must be a list of exactly ${n} numbers.`);
    return new Array(n).fill(Math.min(max, Math.max(min, 1)));
  }
  return v.map((x, i) => num(c, `${path}[${i}]`, x, min, max, `${what} entry ${i}`));
}

function unknownKeys(c: Ctx, path: string, o: Obj, allowed: string[]) {
  for (const k of Object.keys(o)) if (!allowed.includes(k)) c.err(path, `unknown key "${k}" (allowed for this kind: ${allowed.join(", ")}).`);
}

/** Do segments ab and cd properly cross (not just touch at an end)? */
function crosses(a: number[], b: number[], c: number[], d: number[]): boolean {
  const o = (p: number[], q: number[], r: number[]) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d);
  return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
}

function node(c: Ctx, path: string, v: unknown, depth: number): ShapeNode | null {
  if (!isObj(v)) {
    c.err(path, "must be an object with a \"kind\".");
    return null;
  }
  c.nodes++;
  if (c.nodes === L.maxNodes + 1) c.err(path, `too many nodes: the limit is ${L.maxNodes} in total.`);
  if (depth > L.maxDepth) {
    c.err(path, `nested too deep: the limit is ${L.maxDepth} levels.`);
    return null;
  }
  const kind = v.kind;
  if (typeof kind !== "string" || !(NODE_KINDS as readonly string[]).includes(kind)) {
    c.err(path, `unknown kind ${JSON.stringify(kind)}. Allowed kinds: ${NODE_KINDS.join(", ")}.`);
    return null;
  }
  const k = kind as NodeKind;
  unknownKeys(c, path, v, ["kind", "part", "colorRole", ...KEYS[k]]);

  const out: Obj = { kind: k };
  if (v.part !== undefined) {
    if (typeof v.part !== "string" || !L.partIdPattern.test(v.part)) {
      c.err(`${path}.part`, "must be 1 to 32 characters: lower case letters, digits and dashes, starting with a letter (for example \"left-ventricle\").");
    } else out.part = v.part;
  }
  if (v.colorRole !== undefined) {
    if (typeof v.colorRole !== "string" || !(COLOR_ROLES as readonly string[]).includes(v.colorRole)) {
      c.err(`${path}.colorRole`, `must be one of: ${COLOR_ROLES.join(", ")}.`);
    } else out.colorRole = v.colorRole;
  }

  const size = (key: string, what: string) => num(c, `${path}.${key}`, v[key], L.sizeMin, L.sizeMax, what);
  const child = (key: string) => node(c, `${path}.${key}`, v[key], depth + 1);
  const list = (key: string) => {
    const raw = v[key];
    if (!Array.isArray(raw)) {
      c.err(`${path}.${key}`, "must be a list of nodes.");
      return [];
    }
    if (raw.length < 1 || raw.length > L.maxChildren) c.err(`${path}.${key}`, `must hold 1 to ${L.maxChildren} nodes, but holds ${raw.length}.`);
    return raw.slice(0, L.maxChildren).map((x, i) => node(c, `${path}.${key}[${i}]`, x, depth + 1));
  };

  switch (k) {
    case "sphere": out.r = size("r", "radius r"); break;
    case "box": out.size = vec(c, `${path}.size`, v.size, 3, L.sizeMin, L.sizeMax, "size"); break;
    case "capsule": case "cylinder": case "cone":
      out.r = size("r", "radius r");
      out.h = size("h", "height h");
      break;
    case "torus":
      out.R = size("R", "ring radius R");
      out.r = size("r", "tube radius r");
      break;
    case "ellipsoid": out.radii = vec(c, `${path}.radii`, v.radii, 3, L.sizeMin, L.sizeMax, "radii"); break;
    case "union": case "intersect": out.children = list("children"); break;
    case "smoothUnion":
      out.k = num(c, `${path}.k`, v.k, L.blendMin, L.blendMax, "blend k");
      out.children = list("children");
      break;
    case "subtract": out.base = child("base"); out.cut = child("cut"); break;
    case "move": out.by = vec(c, `${path}.by`, v.by, 3, -L.coord, L.coord, "offset by"); out.child = child("child"); break;
    case "rotate": out.deg = vec(c, `${path}.deg`, v.deg, 3, -L.angleMax, L.angleMax, "angles deg"); out.child = child("child"); break;
    case "scale":
      out.by = Array.isArray(v.by)
        ? vec(c, `${path}.by`, v.by, 3, L.scaleMin, L.scaleMax, "scale by")
        : num(c, `${path}.by`, v.by, L.scaleMin, L.scaleMax, "scale by");
      out.child = child("child");
      break;
    case "taper": out.amount = num(c, `${path}.amount`, v.amount, -L.taperMax, L.taperMax, "taper amount"); out.child = child("child"); break;
    case "bend": out.amount = num(c, `${path}.amount`, v.amount, -L.bendMax, L.bendMax, "bend amount"); out.child = child("child"); break;
    case "twist": out.amount = num(c, `${path}.amount`, v.amount, -L.twistMax, L.twistMax, "twist amount"); out.child = child("child"); break;
    case "lathe": out.profile = lathe(c, `${path}.profile`, v.profile); break;
    case "sweep": out.points = sweep(c, `${path}.points`, v.points); break;
  }
  return out as unknown as ShapeNode;
}

function lathe(c: Ctx, path: string, raw: unknown): [number, number][] {
  if (!Array.isArray(raw)) {
    c.err(path, "must be a list of [r, y] points.");
    return [];
  }
  if (raw.length < L.minProfilePoints || raw.length > L.maxProfilePoints) {
    c.err(path, `must hold ${L.minProfilePoints} to ${L.maxProfilePoints} points, but holds ${raw.length}.`);
  }
  const pts = raw.slice(0, L.maxProfilePoints).map((p, i) => {
    const v = vec(c, `${path}[${i}]`, p, 2, -L.coord, L.coord, "point [r, y]");
    if (v[0] < 0) c.err(`${path}[${i}]`, `r is ${v[0]} but r is the distance from the spin axis and cannot be negative.`);
    return [v[0], v[1]] as [number, number];
  });
  if (pts.length < 3) return pts;
  if (pts.every((p) => p[0] <= 0)) c.err(path, "every point sits on the axis (r is 0), so there is nothing to spin. Give some points r above 0.");
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-4) c.err(path, `points ${i} and ${(i + 1) % pts.length} are the same spot. Remove the repeat.`);
  }
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  if (Math.abs(area) / 2 < 1e-4) c.err(path, "the outline encloses no area (the points lie on one line). Give it some width.");
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 2; j < pts.length; j++) {
      if (i === 0 && j === pts.length - 1) continue; // neighbours through the closing edge
      if (crosses(pts[i], pts[(i + 1) % pts.length], pts[j], pts[(j + 1) % pts.length])) {
        c.err(path, `the outline crosses itself (segment ${i} to ${i + 1} cuts segment ${j} to ${(j + 1) % pts.length}). Reorder the points so they go round once.`);
        return pts;
      }
    }
  }
  return pts;
}

function sweep(c: Ctx, path: string, raw: unknown): [number, number, number, number][] {
  if (!Array.isArray(raw)) {
    c.err(path, "must be a list of [x, y, z, radius] points.");
    return [];
  }
  if (raw.length < L.minPathPoints || raw.length > L.maxPathPoints) {
    c.err(path, `must hold ${L.minPathPoints} to ${L.maxPathPoints} points, but holds ${raw.length}.`);
  }
  const pts = raw.slice(0, L.maxPathPoints).map((p, i) => {
    if (!Array.isArray(p) || p.length !== 4) {
      c.err(`${path}[${i}]`, "must be [x, y, z, radius], four numbers.");
      return [0, 0, 0, 1] as [number, number, number, number];
    }
    const xyz = [0, 1, 2].map((j) => num(c, `${path}[${i}][${j}]`, p[j], -L.coord, L.coord, "coordinate"));
    const r = num(c, `${path}[${i}][3]`, p[3], L.sizeMin, L.sizeMax, "tube radius");
    return [xyz[0], xyz[1], xyz[2], r] as [number, number, number, number];
  });
  for (let i = 1; i < pts.length; i++) {
    if (Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]) < 1e-3) {
      c.err(path, `points ${i - 1} and ${i} are in the same place, so the path has no length there. Move one.`);
    }
  }
  return pts;
}

/** The child nodes of a node, in order. */
export function childrenOf(n: ShapeNode): ShapeNode[] {
  const o = n as unknown as Obj;
  const out: ShapeNode[] = [];
  if (Array.isArray(o.children)) out.push(...(o.children as ShapeNode[]));
  for (const key of ["base", "cut", "child"]) if (isObj(o[key])) out.push(o[key] as unknown as ShapeNode);
  return out;
}

/** Check a ShapeSpec (or anything a model sent). */
export function validateShape(input: unknown): ShapeCheck {
  const c = new Ctx();
  if (!isObj(input)) return { ok: false, errors: ["spec: must be an object with version, root and optional name."], spec: null };
  unknownKeys(c, "spec", input, ["version", "name", "expectComponents", "root"]);
  if (input.version !== 1) c.err("spec.version", "must be the number 1.");
  const out: Obj = { version: 1 };
  if (input.name !== undefined) {
    if (typeof input.name !== "string" || input.name.length > 60) c.err("spec.name", "must be text of at most 60 characters.");
    else out.name = input.name;
  }
  if (input.expectComponents !== undefined) {
    const n = num(c, "spec.expectComponents", input.expectComponents, 1, L.maxComponents, "expectComponents");
    if (!Number.isInteger(n)) c.err("spec.expectComponents", "must be a whole number.");
    out.expectComponents = n;
  }
  const root = node(c, "spec.root", input.root, 1);
  out.root = root;

  // a part name may be used by several nodes, but it must keep one colour role
  const roles = new Map<string, string>();
  const walk = (n: ShapeNode) => {
    if (n.part && n.colorRole) {
      const prev = roles.get(n.part);
      if (prev && prev !== n.colorRole) c.err("spec", `part "${n.part}" is given two different colour roles (${prev} and ${n.colorRole}). Use one.`);
      roles.set(n.part, n.colorRole);
    }
    childrenOf(n).forEach((x) => x && walk(x));
  };
  if (root) walk(root);

  if (c.errors.length) return { ok: false, errors: c.errors, spec: null };
  return { ok: true, errors: [], spec: out as unknown as ShapeSpec };
}

/** Every distinct part id in a spec, in the order a depth-first walk first meets them. */
export function declaredParts(spec: ShapeSpec): string[] {
  const seen: string[] = [];
  const walk = (n: ShapeNode) => {
    if (n.part && !seen.includes(n.part)) seen.push(n.part);
    childrenOf(n).forEach(walk);
  };
  walk(spec.root);
  return seen;
}

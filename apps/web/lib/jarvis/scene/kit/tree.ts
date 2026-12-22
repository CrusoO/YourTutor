/**
 * Kit piece 1: a branching tree grown by a short rule. Lungs (airways), roots, blood vessels and real trees all branch the same way, so
 * the rule is written once and each object only chooses numbers. Pure and deterministic: the same spec always gives the same branches,
 * and nothing here touches Three.js, so the check can run without a screen.
 */
export type V3 = [number, number, number];

export interface TreeSpec {
  seed: number;
  start: V3;
  /** Direction of the trunk (need not be unit length). */
  dir: V3;
  /** Trunk length. */
  length: number;
  /** Trunk radius at its start. */
  radius: number;
  /** Levels of branching below the trunk (0 = trunk only). */
  depth: number;
  /** Branches at each split. */
  children: number;
  /** How far a child leans away from its parent, in radians. */
  spread: number;
  /** Child length = parent length * shrink (must be < 1). */
  shrink: number;
  /** Radius at a branch's far end = its start radius * taper (must be < 1). */
  taper: number;
}

export interface Branch {
  from: V3;
  to: V3;
  r0: number;
  r1: number;
  length: number;
  depth: number;
  /** Index of the parent branch in the list, -1 for the trunk. */
  parent: number;
}

export const MAX_BRANCHES = 2000;

const rng = (seed: number) => {
  let s = (Math.floor(seed) * 2654435761) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
};

const norm = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Lean `d` away from itself by `angle`, turning around it by `turn`. */
function lean(d: V3, angle: number, turn: number): V3 {
  const ref: V3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = norm(cross(d, ref));
  const w = cross(d, u);
  const c = Math.cos(turn), s = Math.sin(turn);
  const side: V3 = [u[0] * c + w[0] * s, u[1] * c + w[1] * s, u[2] * c + w[2] * s];
  const ca = Math.cos(angle), sa = Math.sin(angle);
  return norm([d[0] * ca + side[0] * sa, d[1] * ca + side[1] * sa, d[2] * ca + side[2] * sa]);
}

export function growTree(spec: TreeSpec): Branch[] {
  if (!(spec.shrink > 0 && spec.shrink < 1)) throw new Error("tree: shrink must be between 0 and 1");
  if (!(spec.taper > 0 && spec.taper < 1)) throw new Error("tree: taper must be between 0 and 1");
  if (spec.depth < 0 || spec.children < 1) throw new Error("tree: bad depth or children");
  let total = 0;
  for (let d = 0, n = 1; d <= spec.depth; d++, n *= spec.children) total += n;
  if (total > MAX_BRANCHES) throw new Error(`tree: ${total} branches is more than ${MAX_BRANCHES}`);

  const rand = rng(spec.seed);
  const out: Branch[] = [];
  const grow = (from: V3, dir: V3, length: number, r0: number, depth: number, parent: number) => {
    const d = norm(dir);
    const to: V3 = [from[0] + d[0] * length, from[1] + d[1] * length, from[2] + d[2] * length];
    const idx = out.length;
    out.push({ from, to, r0, r1: r0 * spec.taper, length, depth, parent });
    if (depth >= spec.depth) return;
    const offset = rand() * Math.PI * 2;
    for (let k = 0; k < spec.children; k++) {
      const turn = offset + (k / spec.children) * Math.PI * 2 + (rand() - 0.5) * 0.5;
      const angle = spec.spread * (0.75 + rand() * 0.5);
      grow(to, lean(d, angle, turn), length * spec.shrink, r0 * spec.taper, depth + 1, idx);
    }
  };
  grow(spec.start, spec.dir, spec.length, spec.radius, 0, -1);
  return out;
}

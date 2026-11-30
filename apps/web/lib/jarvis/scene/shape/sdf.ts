import type { ShapeNode, ShapeSpec, Vec3 } from "./types";
import { childrenOf, declaredParts } from "./validate";

/**
 * Signed distance for a ShapeSpec: how far a point is from the surface, negative inside, positive outside. Also says which named
 * part owns the surface nearest a point. Pure functions of the spec; nothing is random. The spec is assumed to have passed
 * validateShape (this file does not re-check it).
 *
 * Deforms (taper, bend, twist) and non-even scale make the distance only approximate far from the surface, but the sign and the
 * zero surface are right, which is all the mesh builder needs.
 */
type Fn = (x: number, y: number, z: number) => number;

export interface CompiledShape {
  /** Signed distance at a point. */
  distance: Fn;
  /** Index into `parts` of the part that owns the surface nearest this point, or -1 for none. Cheap to call after or instead of distance. */
  partIndexAt: Fn;
  /** Every declared part id. */
  parts: string[];
  /** A generous box that surely contains the whole shape: [minx, miny, minz, maxx, maxy, maxz]. */
  bounds: [number, number, number, number, number, number];
}

type Box = [number, number, number, number, number, number];

const RAD = Math.PI / 180;

/** Rotate (a, b) by angle t. */
const rot2 = (a: number, b: number, t: number): [number, number] => {
  const c = Math.cos(t), s = Math.sin(t);
  return [c * a - s * b, s * a + c * b];
};

function boxCorners(b: Box): Vec3[] {
  const out: Vec3[] = [];
  for (const x of [b[0], b[3]]) for (const y of [b[1], b[4]]) for (const z of [b[2], b[5]]) out.push([x, y, z]);
  return out;
}
function boxOf(points: Vec3[]): Box {
  const b: Box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const p of points) for (let i = 0; i < 3; i++) { b[i] = Math.min(b[i], p[i]); b[i + 3] = Math.max(b[i + 3], p[i]); }
  return b;
}
const joinBoxes = (bs: Box[]): Box => boxOf(bs.flatMap(boxCorners));

/** The taper width factor at height y. Never below 0.1 so the shape cannot vanish or flip. */
const taperFactor = (amount: number, y: number) => Math.max(0.1, 1 - amount * y);

/** Where a bend of curvature k puts the point (x, y) of the straight shape. Used for the bounds only. */
function bendForward(k: number, x: number, y: number): [number, number] {
  const s = k < 0 ? -1 : 1;
  const kk = Math.abs(k), R = 1 / kk, th = kk * y;
  const rad = R - s * x;
  return [s * (R - rad * Math.cos(th)), rad * Math.sin(th)];
}

function boundsOf(n: ShapeNode): Box {
  switch (n.kind) {
    case "sphere": return [-n.r, -n.r, -n.r, n.r, n.r, n.r];
    case "box": return [-n.size[0] / 2, -n.size[1] / 2, -n.size[2] / 2, n.size[0] / 2, n.size[1] / 2, n.size[2] / 2];
    case "capsule": return [-n.r, -(n.h / 2 + n.r), -n.r, n.r, n.h / 2 + n.r, n.r];
    case "cylinder": case "cone": return [-n.r, -n.h / 2, -n.r, n.r, n.h / 2, n.r];
    case "torus": return [-(n.R + n.r), -n.r, -(n.R + n.r), n.R + n.r, n.r, n.R + n.r];
    case "ellipsoid": return [-n.radii[0], -n.radii[1], -n.radii[2], n.radii[0], n.radii[1], n.radii[2]];
    case "union": return joinBoxes(n.children.map(boundsOf));
    case "smoothUnion": {
      const b = joinBoxes(n.children.map(boundsOf));
      return [b[0] - n.k, b[1] - n.k, b[2] - n.k, b[3] + n.k, b[4] + n.k, b[5] + n.k];
    }
    case "intersect": {
      const bs = n.children.map(boundsOf);
      const b: Box = [-Infinity, -Infinity, -Infinity, Infinity, Infinity, Infinity];
      for (const o of bs) for (let i = 0; i < 3; i++) { b[i] = Math.max(b[i], o[i]); b[i + 3] = Math.min(b[i + 3], o[i + 3]); }
      for (let i = 0; i < 3; i++) if (b[i] > b[i + 3]) return [0, 0, 0, 0, 0, 0];
      return b;
    }
    case "subtract": return boundsOf(n.base);
    case "move": {
      const b = boundsOf(n.child);
      return [b[0] + n.by[0], b[1] + n.by[1], b[2] + n.by[2], b[3] + n.by[0], b[4] + n.by[1], b[5] + n.by[2]];
    }
    case "rotate": {
      const pts = boxCorners(boundsOf(n.child)).map((p) => {
        let [x, y, z] = p;
        [y, z] = rot2(y, z, n.deg[0] * RAD);
        [x, z] = rot2(x, z, -n.deg[1] * RAD);
        [x, y] = rot2(x, y, n.deg[2] * RAD);
        return [x, y, z] as Vec3;
      });
      return boxOf(pts);
    }
    case "scale": {
      const s: Vec3 = typeof n.by === "number" ? [n.by, n.by, n.by] : n.by;
      const b = boundsOf(n.child);
      return [b[0] * s[0], b[1] * s[1], b[2] * s[2], b[3] * s[0], b[4] * s[1], b[5] * s[2]];
    }
    case "lathe": {
      let r = 0, lo = Infinity, hi = -Infinity;
      for (const [pr, py] of n.profile) { r = Math.max(r, pr); lo = Math.min(lo, py); hi = Math.max(hi, py); }
      return [-r, lo, -r, r, hi, r];
    }
    case "sweep": {
      const b: Box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (const p of n.points) for (let i = 0; i < 3; i++) { b[i] = Math.min(b[i], p[i] - p[3]); b[i + 3] = Math.max(b[i + 3], p[i] + p[3]); }
      return b;
    }
    case "taper": {
      const b = boundsOf(n.child);
      const f = Math.max(taperFactor(n.amount, b[1]), taperFactor(n.amount, b[4]));
      return [b[0] * f, b[1], b[2] * f, b[3] * f, b[4], b[5] * f];
    }
    case "twist": {
      const b = boundsOf(n.child);
      const r = Math.max(Math.hypot(b[0], b[2]), Math.hypot(b[3], b[2]), Math.hypot(b[0], b[5]), Math.hypot(b[3], b[5]));
      return [-r, b[1], -r, r, b[4], r];
    }
    case "bend": {
      const b = boundsOf(n.child);
      if (Math.abs(n.amount) < 1e-6) return b;
      const pts: Vec3[] = [];
      for (let i = 0; i <= 32; i++) {
        const y = b[1] + ((b[4] - b[1]) * i) / 32;
        for (const x of [b[0], 0, b[3]]) {
          const [bx, by] = bendForward(n.amount, x, y);
          pts.push([bx, by, b[2]], [bx, by, b[5]]);
        }
      }
      const o = boxOf(pts);
      const pad = 0.05 * Math.max(o[3] - o[0], o[4] - o[1], o[5] - o[2]);
      return [o[0] - pad, o[1] - pad, o[2] - pad, o[3] + pad, o[4] + pad, o[5] + pad];
    }
  }
}

/** Shared by all closures of one compiled shape: the part that owns the most recent distance answer. */
interface State { part: number }

function compile(n: ShapeNode, st: State, idx: Map<string, number>): Fn {
  const own = n.part !== undefined ? idx.get(n.part) ?? -1 : -1;
  /** A node's own part only fills in where nothing inside it is named. */
  const label = (f: Fn): Fn => (own < 0 ? f : (x, y, z) => { const d = f(x, y, z); if (st.part < 0) st.part = own; return d; });

  switch (n.kind) {
    case "sphere": { const r = n.r; return (x, y, z) => { st.part = own; return Math.hypot(x, y, z) - r; }; }
    case "ellipsoid": {
      const [a, b, c] = n.radii, m = Math.min(a, b, c);
      return (x, y, z) => {
        st.part = own;
        const k0 = Math.hypot(x / a, y / b, z / c);
        const k1 = Math.hypot(x / (a * a), y / (b * b), z / (c * c));
        return k1 < 1e-12 ? -m : (k0 * (k0 - 1)) / k1;
      };
    }
    case "box": {
      const hx = n.size[0] / 2, hy = n.size[1] / 2, hz = n.size[2] / 2;
      return (x, y, z) => {
        st.part = own;
        const qx = Math.abs(x) - hx, qy = Math.abs(y) - hy, qz = Math.abs(z) - hz;
        return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0);
      };
    }
    case "capsule": {
      const r = n.r, hh = n.h / 2;
      return (x, y, z) => {
        st.part = own;
        const cy = Math.max(-hh, Math.min(hh, y));
        return Math.hypot(x, y - cy, z) - r;
      };
    }
    case "cylinder": {
      const r = n.r, hh = n.h / 2;
      return (x, y, z) => {
        st.part = own;
        const dx = Math.hypot(x, z) - r, dy = Math.abs(y) - hh;
        return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
      };
    }
    case "cone": {
      // wide (radius r) at the bottom, a point at the top
      const r1 = n.r, hh = n.h / 2, k2x = -r1, k2y = 2 * hh, k2d = k2x * k2x + k2y * k2y;
      return (x, y, z) => {
        st.part = own;
        const qx = Math.hypot(x, z);
        const cax = qx - Math.min(qx, y < 0 ? r1 : 0), cay = Math.abs(y) - hh;
        const t = Math.max(0, Math.min(1, ((0 - qx) * k2x + (hh - y) * k2y) / k2d));
        const cbx = qx - 0 + k2x * t, cby = y - hh + k2y * t;
        const s = cbx < 0 && cay < 0 ? -1 : 1;
        return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby));
      };
    }
    case "torus": { const R = n.R, r = n.r; return (x, y, z) => { st.part = own; return Math.hypot(Math.hypot(x, z) - R, y) - r; }; }
    case "lathe": {
      const pts = n.profile, m = pts.length;
      return (x, y, z) => {
        st.part = own;
        const px = Math.hypot(x, z);
        let d = (px - pts[0][0]) ** 2 + (y - pts[0][1]) ** 2;
        let s = 1;
        for (let i = 0, j = m - 1; i < m; j = i, i++) {
          const ex = pts[j][0] - pts[i][0], ey = pts[j][1] - pts[i][1];
          const wx = px - pts[i][0], wy = y - pts[i][1];
          const t = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
          const bx = wx - ex * t, by = wy - ey * t;
          d = Math.min(d, bx * bx + by * by);
          const c1 = y >= pts[i][1], c2 = y < pts[j][1], c3 = ex * wy > ey * wx;
          if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
        }
        return s * Math.sqrt(d);
      };
    }
    case "sweep": {
      const pts = n.points;
      return (x, y, z) => {
        st.part = own;
        let d = Infinity;
        for (let i = 0; i + 1 < pts.length; i++) {
          const a = pts[i], b = pts[i + 1];
          const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
          const px = x - a[0], py = y - a[1], pz = z - a[2];
          const h = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
          const v = Math.hypot(px - bx * h, py - by * h, pz - bz * h) - (a[3] + (b[3] - a[3]) * h);
          if (v < d) d = v;
        }
        return d;
      };
    }
    case "union": case "smoothUnion": case "intersect": {
      const fs = n.children.map((c) => compile(c, st, idx));
      const k = n.kind === "smoothUnion" ? n.k : 0;
      const isect = n.kind === "intersect";
      return label((x, y, z) => {
        let d = fs[0](x, y, z), part = st.part;
        for (let i = 1; i < fs.length; i++) {
          const e = fs[i](x, y, z);
          if (isect) {
            if (e > d) { d = e; part = st.part; }
          } else if (k > 0) {
            const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (e - d)) / k));
            const mixed = e + (d - e) * h - k * h * (1 - h);
            if (e < d) part = st.part; // the nearer piece owns the blend
            d = mixed;
          } else if (e < d) { d = e; part = st.part; }
        }
        st.part = part;
        return d;
      });
    }
    case "subtract": {
      const a = compile(n.base, st, idx), b = compile(n.cut, st, idx);
      return label((x, y, z) => {
        const da = a(x, y, z), pa = st.part;
        const db = -b(x, y, z), pb = st.part;
        if (db > da) { st.part = pb; return db; } // the cut wall belongs to the cutter
        st.part = pa;
        return da;
      });
    }
    case "move": {
      const f = compile(n.child, st, idx), [ox, oy, oz] = n.by;
      return label((x, y, z) => f(x - ox, y - oy, z - oz));
    }
    case "rotate": {
      const f = compile(n.child, st, idx), [ax, ay, az] = n.deg.map((d) => d * RAD);
      return label((x, y, z) => {
        [x, y] = rot2(x, y, -az);
        [x, z] = rot2(x, z, ay);
        [y, z] = rot2(y, z, -ax);
        return f(x, y, z);
      });
    }
    case "scale": {
      const f = compile(n.child, st, idx);
      const s: Vec3 = typeof n.by === "number" ? [n.by, n.by, n.by] : n.by;
      const m = Math.min(s[0], s[1], s[2]);
      return label((x, y, z) => f(x / s[0], y / s[1], z / s[2]) * m);
    }
    case "taper": {
      const f = compile(n.child, st, idx), a = n.amount;
      return label((x, y, z) => { const w = taperFactor(a, y); return f(x / w, y, z / w) * Math.min(1, w); });
    }
    case "twist": {
      const f = compile(n.child, st, idx), k = n.amount;
      return label((x, y, z) => { const [tx, tz] = rot2(x, z, k * y); return f(tx, y, tz); });
    }
    case "bend": {
      const f = compile(n.child, st, idx), k = n.amount;
      if (Math.abs(k) < 1e-6) return label(f);
      const s = k < 0 ? -1 : 1, kk = Math.abs(k), R = 1 / kk;
      return label((x, y, z) => {
        const vx = s * x - R; // from the bend centre
        const rho = Math.hypot(vx, y);
        const th = Math.atan2(y, -vx);
        return f(s * (R - rho), th / kk, z);
      });
    }
  }
}

/** Compile a (validated) spec once, then ask it many questions fast. */
export function compileShape(spec: ShapeSpec): CompiledShape {
  const parts = declaredParts(spec);
  const idx = new Map(parts.map((p, i) => [p, i] as const));
  const st: State = { part: -1 };
  const f = compile(spec.root, st, idx);
  return {
    distance: f,
    partIndexAt: (x, y, z) => { f(x, y, z); return st.part; },
    parts,
    bounds: boundsOf(spec.root),
  };
}

/** Signed distance of a spec at one point. For many points, use compileShape. */
export function distanceAt(spec: ShapeSpec, p: Vec3): number {
  return compileShape(spec).distance(p[0], p[1], p[2]);
}

/** The part id that owns the surface nearest a point, or null when that surface is not in any named part. */
export function partAt(spec: ShapeSpec, p: Vec3): string | null {
  const c = compileShape(spec);
  const i = c.partIndexAt(p[0], p[1], p[2]);
  return i < 0 ? null : c.parts[i];
}

export { childrenOf };

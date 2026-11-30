import { isolatePart } from "./isolate";
import { compileShape, type CompiledShape } from "./sdf";
import type { ShapeSpec, Vec3 } from "./types";

/**
 * Turns a (validated) ShapeSpec into a triangle mesh with surface nets: sample the signed distance on a grid, put one vertex in
 * every grid cell the surface passes through, and join the vertices of neighbouring cells. Deterministic: the same spec and
 * resolution always give byte-identical arrays. Pure TypeScript, no three.js; the arrays can be handed straight to a BufferGeometry.
 *
 * The mesh is auto-centred and scaled so its longest side spans -1 to 1.
 */
export const DEFAULT_RESOLUTION = 40;
export const MAX_RESOLUTION = 64;

export interface ShapeMesh {
  /** x, y, z per vertex. */
  positions: Float32Array;
  /** Unit surface direction per vertex, same layout. */
  normals: Float32Array;
  /** Three per triangle, counter-clockwise seen from outside. */
  indices: Uint32Array;
  /** Per vertex: index into `parts` of the named part that owns it, or -1 when it is in no named part. */
  partIds: Int32Array;
  /** Every declared part id, in a fixed order. */
  parts: string[];
  /** Per part: a point on its surface (the mean of its vertices) for label pins, or null when it has no vertices. */
  anchors: (Vec3 | null)[];
  /** True when the surface ran into the edge of the sampling box, meaning the mesh is cut off and open. */
  clipped: boolean;
  /** The resolution used (after clamping). */
  resolution: number;
  /** The sampling box and the centring used, so a part built on its own can be placed exactly where it sits in the whole. */
  frame: MeshFrame;
}

export interface MeshFrame {
  box: [number, number, number, number, number, number];
  mid: [number, number, number];
  scale: number;
}

export interface BuildOptions {
  /** Cells along the longest side. Default 40, at most 64. */
  resolution?: number;
  /** Build only this named part's own surface (see isolate.ts). Needs `frame` from the whole object's mesh to line up with it. */
  isolate?: string;
  frame?: MeshFrame;
}

const EMPTY = (parts: string[], resolution: number): ShapeMesh => ({
  positions: new Float32Array(0), normals: new Float32Array(0), indices: new Uint32Array(0), partIds: new Int32Array(0),
  parts, anchors: parts.map(() => null), clipped: false, resolution,
  frame: { box: [0, 0, 0, 1, 1, 1], mid: [0, 0, 0], scale: 1 },
});

/** Find a tighter box than the analytic one by probing a coarse grid, so the fine grid is not wasted on empty space. */
function tightBox(c: CompiledShape): [number, number, number, number, number, number] | null {
  const b = c.bounds;
  const ext = Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
  if (!(ext > 0) || !Number.isFinite(ext)) return null;
  const n = 24, cell = ext / n;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const dims = [0, 1, 2].map((i) => Math.max(1, Math.ceil((b[i + 3] - b[i]) / cell)));
  for (let k = 0; k <= dims[2]; k++) for (let j = 0; j <= dims[1]; j++) for (let i = 0; i <= dims[0]; i++) {
    const x = b[0] + i * cell, y = b[1] + j * cell, z = b[2] + k * cell;
    if (c.distance(x, y, z) < cell * 1.2) {
      const p = [x, y, z];
      for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); }
    }
  }
  if (lo[0] === Infinity) return null;
  return [lo[0] - cell, lo[1] - cell, lo[2] - cell, hi[0] + cell, hi[1] + cell, hi[2] + cell];
}

/** Build the mesh for a validated spec. */
export function buildShape(spec: ShapeSpec, opts: BuildOptions = {}): ShapeMesh {
  const res = Math.max(8, Math.min(MAX_RESOLUTION, Math.round(opts.resolution ?? DEFAULT_RESOLUTION)));
  const whole = compileShape(spec);
  let c = whole;
  if (opts.isolate !== undefined) {
    const piece = isolatePart(spec.root, opts.isolate);
    if (!piece) return EMPTY(whole.parts, res);
    c = compileShape({ ...spec, root: piece });
  }
  const box = opts.frame?.box ?? tightBox(whole);
  if (!box) return EMPTY(whole.parts, res);

  const ext = Math.max(box[3] - box[0], box[4] - box[1], box[5] - box[2]);
  const cell = ext / res;
  // two spare samples on every side keep the border outside the shape, so a closed shape stays closed
  const dim = [0, 1, 2].map((i) => Math.ceil((box[i + 3] - box[i]) / cell) + 5);
  const org = [0, 1, 2].map((i) => box[i] - 2 * cell);
  const [nx, ny, nz] = dim;
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);

  const val = new Float64Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    val[at(i, j, k)] = c.distance(org[0] + i * cell, org[1] + j * cell, org[2] + k * cell);
  }

  // one vertex per cell the surface crosses: the mean of where the surface crosses that cell's edges
  const cellVert = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cat = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k);
  const px: number[] = [], py: number[] = [], pz: number[] = [];
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float64Array(8);
  let clipped = false;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let q = 0; q < 8; q++) {
      cv[q] = val[at(i + corner[q][0], j + corner[q][1], k + corner[q][2])];
      if (cv[q] < 0) mask |= 1 << q;
    }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, cnt = 0;
    for (const [a, b] of edges) {
      const va = cv[a], vb = cv[b];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      sx += corner[a][0] + (corner[b][0] - corner[a][0]) * t;
      sy += corner[a][1] + (corner[b][1] - corner[a][1]) * t;
      sz += corner[a][2] + (corner[b][2] - corner[a][2]) * t;
      cnt++;
    }
    if (i < 2 || j < 2 || k < 2 || i > nx - 4 || j > ny - 4 || k > nz - 4) clipped = true;
    cellVert[cat(i, j, k)] = px.length;
    px.push(org[0] + (i + sx / cnt) * cell);
    py.push(org[1] + (j + sy / cnt) * cell);
    pz.push(org[2] + (k + sz / cnt) * cell);
  }
  const nv = px.length;
  if (nv === 0) return EMPTY(c.parts, res);

  // join cells that share a crossing edge into quads (two triangles each), turned to face outward
  const tris: number[] = [];
  const idx3 = [0, 0, 0];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = val[at(i, j, k)];
    for (let axis = 0; axis < 3; axis++) {
      const ni = i + (axis === 0 ? 1 : 0), nj = j + (axis === 1 ? 1 : 0), nk = k + (axis === 2 ? 1 : 0);
      if (ni >= nx || nj >= ny || nk >= nz) continue;
      const v1 = val[at(ni, nj, nk)];
      if (v0 < 0 === v1 < 0) continue;
      const u = (axis + 1) % 3, w = (axis + 2) % 3;
      // the four cells around this edge, going round the axis
      const q: number[] = [];
      for (const [du, dw] of [[-1, -1], [0, -1], [0, 0], [-1, 0]]) {
        idx3[0] = i; idx3[1] = j; idx3[2] = k;
        idx3[u] += du; idx3[w] += dw;
        q.push(cellVert[cat(idx3[0], idx3[1], idx3[2])]);
      }
      if (q.some((v) => v < 0)) continue;
      if (v0 < 0) tris.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      else tris.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }

  // normals from the distance gradient; part owner at each vertex
  const eps = cell * 0.5;
  const rawN = new Float32Array(nv * 3);
  const partIds = new Int32Array(nv);
  for (let v = 0; v < nv; v++) {
    const x = px[v], y = py[v], z = pz[v];
    const gx = c.distance(x + eps, y, z) - c.distance(x - eps, y, z);
    const gy = c.distance(x, y + eps, z) - c.distance(x, y - eps, z);
    const gz = c.distance(x, y, z + eps) - c.distance(x, y, z - eps);
    const len = Math.hypot(gx, gy, gz);
    if (len > 1e-12) { rawN[v * 3] = gx / len; rawN[v * 3 + 1] = gy / len; rawN[v * 3 + 2] = gz / len; }
    else rawN[v * 3 + 1] = 1;
    partIds[v] = opts.isolate !== undefined ? whole.parts.indexOf(opts.isolate) : c.partIndexAt(x, y, z);
  }

  // centre on the origin and scale so the longest side spans -1 to 1
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let v = 0; v < nv; v++) {
    const p = [px[v], py[v], pz[v]];
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); }
  }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const sc = opts.frame ? opts.frame.scale : 2 / size;
  const mid = opts.frame ? opts.frame.mid : [0, 1, 2].map((a) => (lo[a] + hi[a]) / 2);
  const positions = new Float32Array(nv * 3);
  for (let v = 0; v < nv; v++) {
    positions[v * 3] = (px[v] - mid[0]) * sc;
    positions[v * 3 + 1] = (py[v] - mid[1]) * sc;
    positions[v * 3 + 2] = (pz[v] - mid[2]) * sc;
  }

  const sum = whole.parts.map(() => [0, 0, 0, 0]);
  for (let v = 0; v < nv; v++) {
    const p = partIds[v];
    if (p < 0) continue;
    sum[p][0] += positions[v * 3]; sum[p][1] += positions[v * 3 + 1]; sum[p][2] += positions[v * 3 + 2]; sum[p][3]++;
  }
  const anchors = sum.map((s) => (s[3] ? ([s[0] / s[3], s[1] / s[3], s[2] / s[3]] as Vec3) : null));

  return {
    positions, normals: rawN, indices: Uint32Array.from(tris), partIds, parts: whole.parts, anchors, clipped, resolution: res,
    frame: { box, mid: mid as [number, number, number], scale: sc },
  };
}

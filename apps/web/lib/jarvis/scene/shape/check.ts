import { buildShape, type BuildOptions, type ShapeMesh } from "./mesh";
import type { ShapeSpec } from "./types";
import { validateShape } from "./validate";

/**
 * Structural checks on a built mesh, in plain English. They look for the things that make a model-written shape wrong even though
 * every number was legal: nothing there, cut off at the edge, floating pieces, holes in the skin, no real volume, or a named part
 * that never shows up (carved away or buried inside something else).
 */
export interface Finding {
  /** "error" means do not show it; "note" is worth knowing but harmless. */
  severity: "error" | "note";
  message: string;
}

export interface MeshReport {
  ok: boolean;
  findings: Finding[];
  stats: { vertices: number; triangles: number; components: number; volume: number; openEdgeShare: number };
}

/** Longest-side box the mesh is expected to fit in (the builder scales to -1..1, a little slack for rounding). */
const BOUND = 1.02;

/** Run every check. expectComponents defaults to the spec's own number, then 1. */
export function checkMesh(spec: ShapeSpec, mesh: ShapeMesh, opts: { expectComponents?: number } = {}): MeshReport {
  const findings: Finding[] = [];
  const err = (message: string) => findings.push({ severity: "error", message });
  const note = (message: string) => findings.push({ severity: "note", message });
  const nv = mesh.positions.length / 3, nt = mesh.indices.length / 3;
  const stats = { vertices: nv, triangles: nt, components: 0, volume: 0, openEdgeShare: 0 };

  if (nv === 0 || nt === 0) {
    err("The shape is empty: no surface was found. The pieces may be too small, may cancel each other out (a subtract that removes everything, or an intersect of pieces that do not overlap), or sit far apart.");
    return { ok: false, findings, stats };
  }

  // 1. bounds
  let bad = 0;
  for (let i = 0; i < mesh.positions.length; i++) {
    const v = mesh.positions[i];
    if (!Number.isFinite(v) || Math.abs(v) > BOUND) bad++;
  }
  if (bad) err(`${bad} coordinates fall outside the expected box (-1 to 1) or are not numbers, so the mesh is broken or out of bounds.`);
  if (mesh.clipped) err("The shape runs into the edge of the build box and is cut off, so its surface is open there. Check for a very thin or extreme deform (bend, taper, twist).");

  // 2. connected components (union-find over triangle corners)
  const parent = new Int32Array(nv);
  for (let i = 0; i < nv; i++) parent[i] = i;
  const find = (a: number): number => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  for (let t = 0; t < nt; t++) {
    const a = find(mesh.indices[t * 3]), b = find(mesh.indices[t * 3 + 1]), c = find(mesh.indices[t * 3 + 2]);
    if (a !== b) parent[b] = a;
    const a2 = find(a);
    if (a2 !== c) parent[c] = a2;
  }
  const used = new Uint8Array(nv);
  for (let i = 0; i < mesh.indices.length; i++) used[mesh.indices[i]] = 1;
  const roots = new Set<number>();
  for (let i = 0; i < nv; i++) if (used[i]) roots.add(find(i));
  stats.components = roots.size;
  const expected = opts.expectComponents ?? spec.expectComponents ?? 1;
  if (roots.size > expected) {
    err(`The shape is in ${roots.size} separate pieces but was expected to be ${expected}. Something floats free or two parts do not touch; move them together or overlap them a little.`);
  } else if (roots.size < expected) {
    note(`The shape is in ${roots.size} piece${roots.size === 1 ? "" : "s"} but ${expected} were expected; the parts may be joined more than intended.`);
  }

  // 3. watertight: every edge should be shared by exactly two triangles
  const edgeCount = new Map<number, number>();
  const bump = (a: number, b: number) => {
    const key = a < b ? a * nv + b : b * nv + a;
    edgeCount.set(key, (edgeCount.get(key) ?? 0) + 1);
  };
  for (let t = 0; t < nt; t++) {
    const a = mesh.indices[t * 3], b = mesh.indices[t * 3 + 1], c = mesh.indices[t * 3 + 2];
    bump(a, b); bump(b, c); bump(c, a);
  }
  let open = 0;
  for (const n of edgeCount.values()) if (n !== 2) open++;
  stats.openEdgeShare = open / edgeCount.size;
  if (stats.openEdgeShare > 0.002) err(`The surface has holes or is badly tangled (${(stats.openEdgeShare * 100).toFixed(1)}% of edges are not shared by two faces). Walls or fins thinner than about two grid cells are the usual cause; thicken them.`);
  else if (open > 0) note(`The surface has ${open} small flaws where faces do not pair up. It is nearly watertight.`);

  // 4. volume (signed, from the triangles). The mesh spans -1..1, so a full box is 8.
  let vol = 0;
  const P = mesh.positions;
  for (let t = 0; t < nt; t++) {
    const a = mesh.indices[t * 3] * 3, b = mesh.indices[t * 3 + 1] * 3, c = mesh.indices[t * 3 + 2] * 3;
    vol += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) - P[a + 1] * (P[b] * P[c + 2] - P[b + 2] * P[c]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
  }
  stats.volume = vol;
  if (vol < 0) err("The mesh is inside out (its volume is negative).");
  else if (vol < 0.002) err("The shape has almost no volume: it is paper-thin or tiny next to its own length. Thicken it.");
  else if (vol < 0.02) note("The shape is very slender for its size; thin parts may disappear at low resolution.");

  // 5. every declared part must appear
  const seen = new Int32Array(mesh.parts.length);
  for (const p of mesh.partIds) if (p >= 0) seen[p]++;
  mesh.parts.forEach((name, i) => {
    if (seen[i] === 0) err(`The part "${name}" is declared but does not appear in the finished surface. It may be buried inside another piece, carved away, or too small to see.`);
    else if (seen[i] < 6) note(`The part "${name}" is very small in the surface (only ${seen[i]} vertices), so it will be hard to see or tap.`);
  });

  return { ok: !findings.some((f) => f.severity === "error"), findings, stats };
}

export interface BuildResult {
  ok: boolean;
  /** Plain-English messages: validation errors, or the error findings from the mesh checks. Safe to send back to a model to repair from. */
  errors: string[];
  notes: string[];
  spec: ShapeSpec | null;
  mesh: ShapeMesh | null;
  report: MeshReport | null;
}

/** The whole pipeline for untrusted input: validate, build, check. */
export function buildAndCheck(input: unknown, opts: BuildOptions = {}): BuildResult {
  const v = validateShape(input);
  if (!v.ok || !v.spec) return { ok: false, errors: v.errors, notes: [], spec: null, mesh: null, report: null };
  const mesh = buildShape(v.spec, opts);
  const report = checkMesh(v.spec, mesh);
  return {
    ok: report.ok,
    errors: report.findings.filter((f) => f.severity === "error").map((f) => f.message),
    notes: report.findings.filter((f) => f.severity === "note").map((f) => f.message),
    spec: v.spec,
    mesh,
    report,
  };
}

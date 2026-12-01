/**
 * A direct-current circuit solver (modified nodal analysis). Give it a netlist of resistors, bulbs, batteries, switches and ammeters and it
 * computes every node voltage, every current and every power. It draws nothing and a model never supplies a number: the answers come from the
 * maths, and two laws every answer must obey are checked on the result itself (the current into each junction equals the current out, and the
 * power the batteries supply equals the power the resistors use). A circuit that cannot be solved (not closed, shorted, nonsense values) is
 * refused with a plain reason instead of a wrong number.
 *
 * Conventions: a battery's `from` is its negative end and `to` its positive end; `value` is volts for a battery and ohms for a resistor or
 * bulb. A current for a part is the conventional current flowing from its `from` node to its `to` node through it.
 */
export type PartType = "resistor" | "bulb" | "battery" | "switch" | "ammeter";

export interface Part {
  id: string;
  type: PartType;
  from: string;
  to: string;
  /** Ohms (resistor, bulb) or volts (battery). */
  value?: number;
  /** A switch only: open means no current passes. */
  open?: boolean;
}

export interface Solved {
  ok: true;
  voltage: Record<string, number>;
  /** Current through each part, from its `from` node to its `to` node, in amperes. */
  current: Record<string, number>;
  /** Power used (resistor, bulb) or supplied (battery), in watts. */
  power: Record<string, number>;
  /** How far the two laws are from holding exactly (should be about zero). */
  kclResidual: number;
  powerImbalance: number;
}
export interface Refused { ok: false; reason: string }

const EPS = 1e-9;

export function solveCircuit(parts: Part[], ground?: string): Solved | Refused {
  if (!parts.length) return { ok: false, reason: "there is nothing in the circuit" };
  const ids = new Set<string>();
  for (const p of parts) {
    if (ids.has(p.id)) return { ok: false, reason: `two parts are called ${p.id}` };
    ids.add(p.id);
    if (p.from === p.to) return { ok: false, reason: `${p.id} has both ends on the same point` };
    if ((p.type === "resistor" || p.type === "bulb") && !(typeof p.value === "number" && Number.isFinite(p.value) && p.value > 0)) return { ok: false, reason: `${p.id} needs a resistance above zero` };
    if (p.type === "battery" && !(typeof p.value === "number" && Number.isFinite(p.value))) return { ok: false, reason: `${p.id} needs a voltage` };
  }
  const live = parts.filter((p) => !(p.type === "switch" && p.open));
  const nodes = [...new Set(parts.flatMap((p) => [p.from, p.to]))];
  const gnd = ground ?? (nodes.includes("0") ? "0" : (parts.find((p) => p.type === "battery")?.from ?? nodes[0]));
  if (!nodes.includes(gnd)) return { ok: false, reason: "the reference point is not in the circuit" };
  const free = nodes.filter((n) => n !== gnd);
  const col = new Map(free.map((n, i) => [n, i]));
  const sources = live.filter((p) => p.type === "battery" || p.type === "switch" || p.type === "ammeter"); // each adds an unknown current
  const n = free.length + sources.length;
  const A = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const b = new Array<number>(n).fill(0);
  const at = (node: string) => (node === gnd ? -1 : col.get(node)!);

  for (const p of live) {
    if (p.type === "resistor" || p.type === "bulb") {
      const g = 1 / p.value!;
      const i = at(p.from), j = at(p.to);
      if (i >= 0) A[i][i] += g;
      if (j >= 0) A[j][j] += g;
      if (i >= 0 && j >= 0) (A[i][j] -= g, (A[j][i] -= g));
    }
  }
  sources.forEach((p, k) => {
    const row = free.length + k;
    const pos = at(p.to), neg = at(p.from); // the unknown is the current through the source from + to - (inside it)
    if (pos >= 0) (A[pos][row] += 1, (A[row][pos] += 1));
    if (neg >= 0) (A[neg][row] -= 1, (A[row][neg] -= 1));
    b[row] = p.type === "battery" ? p.value! : 0;
  });

  // Gaussian elimination with partial pivoting; a near-zero pivot means the circuit has no single answer
  const x = b.slice();
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[best][c])) best = r;
    if (Math.abs(A[best][c]) < 1e-12) return { ok: false, reason: "the circuit is not closed, or part of it is shorted, so it has no single answer" };
    [A[c], A[best]] = [A[best], A[c]];
    [x[c], x[best]] = [x[best], x[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      if (f === 0) continue;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      x[r] -= f * x[c];
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    let s = x[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  if (!x.every(Number.isFinite)) return { ok: false, reason: "the circuit has no sensible answer" };

  const voltage: Record<string, number> = { [gnd]: 0 };
  for (const nn of free) voltage[nn] = x[col.get(nn)!];
  const current: Record<string, number> = {};
  const power: Record<string, number> = {};
  for (const p of parts) {
    if (p.type === "switch" && p.open) {
      current[p.id] = 0;
      power[p.id] = 0;
    } else if (p.type === "resistor" || p.type === "bulb") {
      current[p.id] = (voltage[p.from] - voltage[p.to]) / p.value!;
      power[p.id] = current[p.id] ** 2 * p.value!;
    }
  }
  sources.forEach((p, k) => {
    current[p.id] = -x[free.length + k]; // through the source from its negative end to its positive end (so a battery that is supplying has a positive current)
    power[p.id] = p.type === "battery" ? p.value! * current[p.id] : 0;
  });

  // the two laws, checked on the answer itself
  const net: Record<string, number> = Object.fromEntries(nodes.map((nn) => [nn, 0]));
  for (const p of parts) (net[p.from] -= current[p.id], (net[p.to] += current[p.id]));
  const kclResidual = Math.max(...Object.values(net).map(Math.abs));
  const supplied = parts.filter((p) => p.type === "battery").reduce((s, p) => s + power[p.id], 0);
  const used = parts.filter((p) => p.type === "resistor" || p.type === "bulb").reduce((s, p) => s + power[p.id], 0);
  const powerImbalance = Math.abs(supplied - used);
  if (kclResidual > 1e-6 * Math.max(1, ...Object.values(current).map(Math.abs)) + EPS) return { ok: false, reason: "the answer failed the junction check, so it is not trusted" };
  return { ok: true, voltage, current, power, kclResidual, powerImbalance };
}

/** Resistors end to end: the resistances add. */
export const seriesResistance = (...r: number[]): number => r.reduce((s, x) => s + x, 0);
/** Resistors side by side: the reciprocals add. */
export const parallelResistance = (...r: number[]): number => 1 / r.reduce((s, x) => s + 1 / x, 0);

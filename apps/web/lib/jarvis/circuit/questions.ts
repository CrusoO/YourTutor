import { parallelResistance, seriesResistance, solveCircuit, type Part } from "./solve";

/**
 * Electricity questions made from templates (Class 10 level). A template picks clean numbers from a seed, writes the question in our own
 * words, and works out the answer; nothing is copied from a book or an exam paper, and no model writes anything. Every question is then
 * checked a second way (`verify`): the circuit solver for circuits, and a different closed-form route for the rest, with the units
 * compared. A question that fails either check cannot be produced.
 */
export interface Question {
  id: string; // template id and seed, so the same question can always be made again
  template: string;
  text: string;
  answer: { value: number; unit: string };
  /** The steps of a worked solution, each a plain sentence with its numbers. */
  solution: string[];
  givens: Record<string, number>;
}
export interface Template { id: string; title: string; unit: string; build(rng: Rng): Omit<Question, "id" | "template"> }

export type Rng = { int(lo: number, hi: number): number; pick<T>(xs: readonly T[]): T };
export function rngFor(seed: number): Rng {
  // scramble the seed first: a plain LCG gives near-identical first outputs for small neighbouring seeds
  let s = Math.imul((seed >>> 0) ^ 0x9e3779b9, 2654435761) >>> 0 || 1;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)), pick: (xs) => xs[Math.floor(next() * xs.length)]! };
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const num = (n: number) => String(r2(n));
/** Resistor pairs in parallel that give a whole-number total (ohms), so the numbers stay clean. */
const NICE_PARALLEL: ReadonlyArray<readonly [number, number, number]> = [[6, 3, 2], [12, 4, 3], [10, 10, 5], [20, 5, 4], [30, 20, 12], [15, 10, 6], [12, 6, 4], [8, 8, 4], [24, 8, 6], [60, 20, 15]];
const CURRENTS = [0.5, 1, 1.5, 2, 2.5, 3, 4, 5] as const;

export const TEMPLATES: Template[] = [
  {
    id: "ohm-voltage", title: "Voltage from current and resistance", unit: "V",
    build: (g) => { const I = g.pick(CURRENTS), R = g.int(2, 30), V = I * R;
      return { text: `A current of ${num(I)} A flows through a resistor of ${R} Ω. What is the potential difference across the resistor?`, answer: { value: r2(V), unit: "V" }, solution: [`V = I × R`, `V = ${num(I)} × ${R} = ${num(V)} V`], givens: { I, R } }; },
  },
  {
    id: "ohm-current", title: "Current from voltage and resistance", unit: "A",
    build: (g) => { const I = g.pick(CURRENTS), R = g.int(2, 30), V = I * R;
      return { text: `A ${num(V)} V supply is connected across a ${R} Ω heater coil. How much current flows through it?`, answer: { value: r2(I), unit: "A" }, solution: [`I = V ÷ R`, `I = ${num(V)} ÷ ${R} = ${num(I)} A`], givens: { V, R } }; },
  },
  {
    id: "ohm-resistance", title: "Resistance from voltage and current", unit: "Ω",
    build: (g) => { const I = g.pick(CURRENTS), R = g.int(2, 40), V = I * R;
      return { text: `A potential difference of ${num(V)} V drives a current of ${num(I)} A through a wire. What is the resistance of the wire?`, answer: { value: r2(R), unit: "Ω" }, solution: [`R = V ÷ I`, `R = ${num(V)} ÷ ${num(I)} = ${num(R)} Ω`], givens: { V, I } }; },
  },
  {
    id: "series-total", title: "Resistors in series", unit: "Ω",
    build: (g) => { const a = g.int(1, 15), b = g.int(1, 15), c = g.int(1, 15);
      return { text: `Three resistors of ${a} Ω, ${b} Ω and ${c} Ω are joined end to end. What is their combined resistance?`, answer: { value: a + b + c, unit: "Ω" }, solution: [`In series the resistances add: R = R₁ + R₂ + R₃`, `R = ${a} + ${b} + ${c} = ${a + b + c} Ω`], givens: { R1: a, R2: b, R3: c } }; },
  },
  {
    id: "series-current", title: "Current in a series circuit", unit: "A",
    build: (g) => { const I = g.pick(CURRENTS), a = g.int(2, 12), b = g.int(2, 12), V = I * (a + b);
      return { text: `A ${num(V)} V battery is connected to a ${a} Ω resistor and a ${b} Ω resistor in series. What current flows in the circuit?`, answer: { value: r2(I), unit: "A" }, solution: [`The total resistance is ${a} + ${b} = ${a + b} Ω`, `I = V ÷ R = ${num(V)} ÷ ${a + b} = ${num(I)} A`], givens: { V, R1: a, R2: b } }; },
  },
  {
    id: "parallel-total", title: "Two resistors in parallel", unit: "Ω",
    build: (g) => { const [a0, b0, t] = g.pick(NICE_PARALLEL), [a, b] = g.int(0, 1) ? [a0, b0] : [b0, a0];
      return { text: `A ${a} Ω resistor and a ${b} Ω resistor are connected side by side. What is their combined resistance?`, answer: { value: t, unit: "Ω" }, solution: [`In parallel: 1/R = 1/R₁ + 1/R₂`, `1/R = 1/${a} + 1/${b}, so R = ${a} × ${b} ÷ (${a} + ${b}) = ${t} Ω`], givens: { R1: a, R2: b } }; },
  },
  {
    id: "parallel-current", title: "Total current from a parallel pair", unit: "A",
    build: (g) => { const [a, b, t] = g.pick(NICE_PARALLEL), V = t * g.pick([1, 2, 3, 4, 5]), I = V / t;
      return { text: `A ${V} V battery is connected across a ${a} Ω resistor and a ${b} Ω resistor placed in parallel. What total current does the battery supply?`, answer: { value: r2(I), unit: "A" }, solution: [`The combined resistance is ${t} Ω`, `I = V ÷ R = ${V} ÷ ${t} = ${num(I)} A`], givens: { V, R1: a, R2: b } }; },
  },
  {
    id: "mixed-total", title: "A resistor in series with a parallel pair", unit: "Ω",
    build: (g) => { const [a, b, t] = g.pick(NICE_PARALLEL), c = g.int(1, 12);
      return { text: `A ${c} Ω resistor is joined in series with a pair of ${a} Ω and ${b} Ω resistors that are in parallel. What is the resistance of the whole combination?`, answer: { value: c + t, unit: "Ω" }, solution: [`The parallel pair gives ${t} Ω`, `Adding the series resistor: ${c} + ${t} = ${c + t} Ω`], givens: { R0: c, R1: a, R2: b } }; },
  },
  {
    id: "divider-voltage", title: "Voltage across one of two series resistors", unit: "V",
    build: (g) => { const I = g.pick(CURRENTS), a = g.int(2, 12), b = g.int(2, 12), V = I * (a + b);
      return { text: `A ${num(V)} V supply is connected across a ${a} Ω and a ${b} Ω resistor in series. What is the potential difference across the ${b} Ω resistor?`, answer: { value: r2(I * b), unit: "V" }, solution: [`The current is ${num(V)} ÷ ${a + b} = ${num(I)} A, the same in both`, `V = I × R = ${num(I)} × ${b} = ${num(I * b)} V`], givens: { V, R1: a, R2: b } }; },
  },
  {
    id: "power-vr", title: "Power from voltage and resistance", unit: "W",
    build: (g) => { const I = g.pick(CURRENTS), R = g.int(2, 24), V = I * R, P = V * I;
      return { text: `A ${R} Ω heating element is connected to a ${num(V)} V supply. At what rate does it use electrical energy?`, answer: { value: r2(P), unit: "W" }, solution: [`I = V ÷ R = ${num(V)} ÷ ${R} = ${num(I)} A`, `P = V × I = ${num(V)} × ${num(I)} = ${num(P)} W`], givens: { V, R } }; },
  },
  {
    id: "heat-joule", title: "Heat produced by a current", unit: "J",
    build: (g) => { const I = g.pick([1, 2, 3, 4, 5]), R = g.int(2, 20), t = g.pick([10, 20, 30, 60]), H = I * I * R * t;
      return { text: `A current of ${I} A flows through a ${R} Ω resistor for ${t} seconds. How much heat is produced?`, answer: { value: H, unit: "J" }, solution: [`H = I² × R × t`, `H = ${I}² × ${R} × ${t} = ${H} J`], givens: { I, R, t } }; },
  },
  {
    id: "energy-units", title: "Electrical energy in units", unit: "kWh",
    build: (g) => { const P = g.pick([40, 60, 100, 200, 500, 1000]), h = g.int(1, 8), d = g.pick([10, 20, 30]), E = (P * h * d) / 1000;
      return { text: `An appliance rated ${P} W is used for ${h} hours every day for ${d} days. How much electrical energy does it use, in kilowatt-hours?`, answer: { value: r2(E), unit: "kWh" }, solution: [`Energy = power × time = ${P} W × ${h * d} h = ${P * h * d} Wh`, `Dividing by 1000: ${num(E)} kWh`], givens: { P, h, d } }; },
  },
];

export function generate(templateId: string, seed: number): Question {
  const t = TEMPLATES.find((x) => x.id === templateId);
  if (!t) throw new Error(`no template ${templateId}`);
  const q = t.build(rngFor(seed));
  return { id: `${t.id}:${seed}`, template: t.id, ...q };
}

const close = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const solverCurrent = (parts: Part[], id: string): number => {
  const r = solveCircuit(parts);
  if (!r.ok) throw new Error(r.reason);
  return Math.abs(r.current[id]!);
};

/**
 * Checks a question a second way, from its givens only: the circuit solver for circuits, a different formula for the rest. Returns the
 * problems found (empty when the answer and its unit are right).
 */
export function verify(q: Question): string[] {
  const g = q.givens;
  const t = TEMPLATES.find((x) => x.id === q.template);
  if (!t) return [`unknown template ${q.template}`];
  const out: string[] = [];
  if (q.answer.unit !== t.unit) out.push(`unit ${q.answer.unit} is not ${t.unit}`);
  let expect: number;
  const bat = (V: number): Part => ({ id: "B", type: "battery", from: "0", to: "a", value: V });
  switch (q.template) {
    case "ohm-voltage": expect = g.I! * g.R!; break;
    case "ohm-current": expect = g.V! / g.R!; break;
    case "ohm-resistance": expect = g.V! / g.I!; break;
    case "series-total": expect = seriesResistance(g.R1!, g.R2!, g.R3!); break;
    case "series-current": expect = solverCurrent([bat(g.V!), { id: "R1", type: "resistor", from: "a", to: "b", value: g.R1! }, { id: "R2", type: "resistor", from: "b", to: "0", value: g.R2! }], "B"); break;
    case "parallel-total": expect = parallelResistance(g.R1!, g.R2!); break;
    case "parallel-current": expect = solverCurrent([bat(g.V!), { id: "R1", type: "resistor", from: "a", to: "0", value: g.R1! }, { id: "R2", type: "resistor", from: "a", to: "0", value: g.R2! }], "B"); break;
    case "mixed-total": { const V = 1, r = solveCircuit([bat(V), { id: "R0", type: "resistor", from: "a", to: "b", value: g.R0! }, { id: "R1", type: "resistor", from: "b", to: "0", value: g.R1! }, { id: "R2", type: "resistor", from: "b", to: "0", value: g.R2! }]); if (!r.ok) return [r.reason]; expect = V / Math.abs(r.current.B!); break; }
    case "divider-voltage": { const r = solveCircuit([bat(g.V!), { id: "R1", type: "resistor", from: "a", to: "b", value: g.R1! }, { id: "R2", type: "resistor", from: "b", to: "0", value: g.R2! }]); if (!r.ok) return [r.reason]; expect = Math.abs(r.voltage.b! - r.voltage["0"]!); break; }
    case "power-vr": expect = (g.V! * g.V!) / g.R!; break;
    case "heat-joule": expect = g.I! * g.I! * g.R! * g.t!; break;
    case "energy-units": expect = (g.P! / 1000) * (g.h! * g.d!); break;
    default: return [`no check for ${q.template}`];
  }
  if (!close(q.answer.value, r2(expect)) && !close(q.answer.value, expect)) out.push(`answer ${q.answer.value} but the check gives ${r2(expect)}`);
  if (!Number.isFinite(q.answer.value) || q.answer.value <= 0) out.push("the answer must be a positive number");
  if (q.solution.length < 2 || q.solution.some((s) => !s.trim())) out.push("the worked solution is missing");
  if (!/[0-9]/.test(q.text) || !q.text.endsWith("?")) out.push("the question text is not a question with numbers");
  return out;
}

/** A practice set: n questions, each from the next template and seed, all checked. */
export function practiceSet(n: number, seed = 1): Question[] {
  const out: Question[] = [];
  for (let i = 0; i < n; i++) {
    const t = TEMPLATES[i % TEMPLATES.length]!;
    const q = generate(t.id, seed * 1000 + Math.floor(i / TEMPLATES.length) + 1);
    const problems = verify(q);
    if (problems.length) throw new Error(`${q.id}: ${problems.join("; ")}`);
    out.push(q);
  }
  return out;
}

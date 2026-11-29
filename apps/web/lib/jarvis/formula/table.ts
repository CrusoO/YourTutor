import type { Formula, Var, Vals } from "./types";

/**
 * The formula table: one data row per relation. Each variable has an explicit solve function (no symbolic algebra).
 * All values are SI. Dimensions are checked from `terms` (see check.ts); a test walks every row.
 */
const v = (sym: string, concept: string, dim: Var["dim"], o: Partial<Var> = {}): Var => ({ sym, concept, dim, ...o });
const G = v("g", "gravity", "accel", { default: 9.8, sign: "pos" });

/** The smallest positive time for s = u t + a t^2 / 2. */
function motionTime(x: Vals): number {
  const { s, u, a } = x;
  if (a === 0) return u === 0 ? NaN : s / u;
  const disc = u * u + 2 * a * s;
  if (disc < 0) return NaN;
  const r = Math.sqrt(disc);
  const roots = [(-u + r) / a, (-u - r) / a].filter((t) => t > 0);
  return roots.length ? Math.min(...roots) : NaN;
}

const TWO_PI = 2 * Math.PI;
const YEAR = 1 / 31557600;

export const FORMULAS: Formula[] = [
  {
    id: "speed",
    eq: "v = d / t",
    vars: [v("v", "speed", "speed"), v("d", "distance", "length"), v("t", "time", "time", { sign: "pos" })],
    solve: { v: ["d / t", (x) => x.d / x.t], d: ["v * t", (x) => x.v * x.t], t: ["d / v", (x) => x.d / x.v] },
    terms: [{ v: 1 }, { d: 1, t: -1 }],
    forward: "v",
  },
  {
    id: "vu_at",
    eq: "v = u + a t",
    vars: [
      v("v", "finalSpeed", "speed", { rank: 2, zeroWhen: "end" }),
      v("u", "initialSpeed", "speed", { rank: 1, zeroWhen: "start" }),
      v("a", "acceleration", "accel"),
      v("t", "time", "time", { sign: "pos" }),
    ],
    solve: {
      v: ["u + a * t", (x) => x.u + x.a * x.t],
      u: ["v - a * t", (x) => x.v - x.a * x.t],
      a: ["(v - u) / t", (x) => (x.v - x.u) / x.t],
      t: ["(v - u) / a", (x) => (x.v - x.u) / x.a],
    },
    terms: [{ v: 1 }, { u: 1 }, { a: 1, t: 1 }],
    forward: "v",
  },
  {
    id: "suat",
    eq: "s = u t + 1/2 a t^2",
    vars: [
      v("s", "displacement", "length"),
      v("u", "initialSpeed", "speed", { zeroWhen: "start" }),
      v("a", "acceleration", "accel"),
      v("t", "time", "time", { sign: "pos" }),
    ],
    solve: {
      s: ["u * t + 1/2 * a * t^2", (x) => x.u * x.t + 0.5 * x.a * x.t * x.t],
      u: ["(s - 1/2 * a * t^2) / t", (x) => (x.s - 0.5 * x.a * x.t * x.t) / x.t],
      a: ["2 * (s - u * t) / t^2", (x) => (2 * (x.s - x.u * x.t)) / (x.t * x.t)],
      t: ["the positive t that satisfies 1/2 * a * t^2 + u * t - s = 0", motionTime],
    },
    terms: [{ s: 1 }, { u: 1, t: 1 }, { a: 1, t: 2 }],
    forward: "s",
  },
  {
    id: "v2",
    eq: "v^2 = u^2 + 2 a s",
    vars: [
      v("v", "finalSpeed", "speed", { rank: 2, zeroWhen: "end" }),
      v("u", "initialSpeed", "speed", { rank: 1, zeroWhen: "start" }),
      v("a", "acceleration", "accel"),
      v("s", "displacement", "length"),
    ],
    solve: {
      v: ["sqrt(u^2 + 2 * a * s)", (x) => Math.sqrt(x.u * x.u + 2 * x.a * x.s)],
      u: ["sqrt(v^2 - 2 * a * s)", (x) => Math.sqrt(x.v * x.v - 2 * x.a * x.s)],
      a: ["(v^2 - u^2) / (2 * s)", (x) => (x.v * x.v - x.u * x.u) / (2 * x.s)],
      s: ["(v^2 - u^2) / (2 * a)", (x) => (x.v * x.v - x.u * x.u) / (2 * x.a)],
    },
    terms: [{ v: 2 }, { u: 2 }, { a: 1, s: 1 }],
    forward: "v",
  },
  {
    id: "newton2",
    eq: "F = m a",
    vars: [v("F", "force", "force"), v("m", "mass", "mass", { sign: "pos" }), v("a", "acceleration", "accel")],
    solve: { F: ["m * a", (x) => x.m * x.a], m: ["F / a", (x) => x.F / x.a], a: ["F / m", (x) => x.F / x.m] },
    terms: [{ F: 1 }, { m: 1, a: 1 }],
    forward: "F",
  },
  {
    id: "weight",
    eq: "W = m g",
    vars: [v("W", "weight", "force", { sign: "nonneg" }), v("m", "mass", "mass", { sign: "pos" }), G],
    solve: { W: ["m * g", (x) => x.m * x.g], m: ["W / g", (x) => x.W / x.g], g: ["W / m", (x) => x.W / x.m] },
    terms: [{ W: 1 }, { m: 1, g: 1 }],
    forward: "W",
  },
  {
    id: "momentum",
    eq: "p = m v",
    vars: [v("p", "momentum", "momentum"), v("m", "mass", "mass", { sign: "pos" }), v("v", "speed", "speed")],
    solve: { p: ["m * v", (x) => x.m * x.v], m: ["p / v", (x) => x.p / x.v], v: ["p / m", (x) => x.p / x.m] },
    terms: [{ p: 1 }, { m: 1, v: 1 }],
    forward: "p",
  },
  {
    id: "pressure",
    eq: "P = F / A",
    vars: [v("P", "pressure", "pressure"), v("F", "force", "force"), v("A", "area", "area", { sign: "pos" })],
    solve: { P: ["F / A", (x) => x.F / x.A], F: ["P * A", (x) => x.P * x.A], A: ["F / P", (x) => x.F / x.P] },
    terms: [{ P: 1 }, { F: 1, A: -1 }],
    forward: "P",
  },
  {
    id: "work",
    eq: "W = F d",
    vars: [v("W", "work", "energy"), v("F", "force", "force"), v("d", "distance", "length")],
    solve: { W: ["F * d", (x) => x.F * x.d], F: ["W / d", (x) => x.W / x.d], d: ["W / F", (x) => x.W / x.F] },
    terms: [{ W: 1 }, { F: 1, d: 1 }],
    forward: "W",
  },
  {
    id: "hooke",
    eq: "F = k x",
    vars: [v("F", "force", "force"), v("k", "springConstant", "springK", { sign: "pos" }), v("x", "extension", "length")],
    solve: { F: ["k * x", (x) => x.k * x.x], k: ["F / x", (x) => x.F / x.x], x: ["F / k", (x) => x.F / x.k] },
    terms: [{ F: 1 }, { k: 1, x: 1 }],
    forward: "F",
  },
  {
    id: "friction",
    eq: "f = mu N",
    vars: [v("f", "friction", "force"), v("mu", "frictionCoef", "none", { sign: "nonneg", aliases: ["u"] }), v("N", "normalForce", "force")],
    solve: { f: ["mu * N", (x) => x.mu * x.N], mu: ["f / N", (x) => x.f / x.N], N: ["f / mu", (x) => x.f / x.mu] },
    terms: [{ f: 1 }, { mu: 1, N: 1 }],
    forward: "f",
    cues: ["friction", "coefficient"],
  },
  {
    id: "centripetal",
    eq: "F = m v^2 / r",
    vars: [v("F", "force", "force"), v("m", "mass", "mass", { sign: "pos" }), v("v", "speed", "speed"), v("r", "radius", "length", { sign: "pos" })],
    solve: {
      F: ["m * v^2 / r", (x) => (x.m * x.v * x.v) / x.r],
      m: ["F * r / v^2", (x) => (x.F * x.r) / (x.v * x.v)],
      v: ["sqrt(F * r / m)", (x) => Math.sqrt((x.F * x.r) / x.m)],
      r: ["m * v^2 / F", (x) => (x.m * x.v * x.v) / x.F],
    },
    terms: [{ F: 1 }, { m: 1, v: 2, r: -1 }],
    forward: "F",
  },
  {
    id: "ke",
    eq: "E = 1/2 m v^2",
    vars: [v("E", "kineticEnergy", "energy", { sign: "nonneg" }), v("m", "mass", "mass", { sign: "pos" }), v("v", "speed", "speed")],
    solve: {
      E: ["1/2 * m * v^2", (x) => 0.5 * x.m * x.v * x.v],
      m: ["2 * E / v^2", (x) => (2 * x.E) / (x.v * x.v)],
      v: ["sqrt(2 * E / m)", (x) => Math.sqrt((2 * x.E) / x.m)],
    },
    terms: [{ E: 1 }, { m: 1, v: 2 }],
    forward: "E",
  },
  {
    id: "pe",
    eq: "E = m g h",
    vars: [v("E", "potentialEnergy", "energy"), v("m", "mass", "mass", { sign: "pos" }), G, v("h", "height", "length")],
    solve: {
      E: ["m * g * h", (x) => x.m * x.g * x.h],
      m: ["E / (g * h)", (x) => x.E / (x.g * x.h)],
      g: ["E / (m * h)", (x) => x.E / (x.m * x.h)],
      h: ["E / (m * g)", (x) => x.E / (x.m * x.g)],
    },
    terms: [{ E: 1 }, { m: 1, g: 1, h: 1 }],
    forward: "E",
  },
  {
    id: "power",
    eq: "P = E / t",
    vars: [v("P", "power", "power"), v("E", "energy", "energy"), v("t", "time", "time", { sign: "pos" })],
    solve: { P: ["E / t", (x) => x.E / x.t], E: ["P * t", (x) => x.P * x.t], t: ["E / P", (x) => x.E / x.P] },
    terms: [{ P: 1 }, { E: 1, t: -1 }],
    forward: "P",
  },
  {
    id: "ohm",
    eq: "V = I R",
    vars: [v("V", "voltage", "voltage"), v("I", "current", "current"), v("R", "resistance", "resistance", { sign: "nonneg" })],
    solve: { V: ["I * R", (x) => x.I * x.R], I: ["V / R", (x) => x.V / x.R], R: ["V / I", (x) => x.V / x.I] },
    terms: [{ V: 1 }, { I: 1, R: 1 }],
    forward: "V",
  },
  {
    id: "power_vi",
    eq: "P = V I",
    vars: [v("P", "power", "power"), v("V", "voltage", "voltage"), v("I", "current", "current")],
    solve: { P: ["V * I", (x) => x.V * x.I], V: ["P / I", (x) => x.P / x.I], I: ["P / V", (x) => x.P / x.V] },
    terms: [{ P: 1 }, { V: 1, I: 1 }],
    forward: "P",
  },
  {
    id: "power_i2r",
    eq: "P = I^2 R",
    vars: [v("P", "power", "power"), v("I", "current", "current"), v("R", "resistance", "resistance", { sign: "nonneg" })],
    solve: { P: ["I^2 * R", (x) => x.I * x.I * x.R], I: ["sqrt(P / R)", (x) => Math.sqrt(x.P / x.R)], R: ["P / I^2", (x) => x.P / (x.I * x.I)] },
    terms: [{ P: 1 }, { I: 2, R: 1 }],
    forward: "P",
  },
  {
    id: "power_v2r",
    eq: "P = V^2 / R",
    vars: [v("P", "power", "power"), v("V", "voltage", "voltage"), v("R", "resistance", "resistance", { sign: "pos" })],
    solve: { P: ["V^2 / R", (x) => (x.V * x.V) / x.R], V: ["sqrt(P * R)", (x) => Math.sqrt(x.P * x.R)], R: ["V^2 / P", (x) => (x.V * x.V) / x.P] },
    terms: [{ P: 1 }, { V: 2, R: -1 }],
    forward: "P",
  },
  {
    id: "charge",
    eq: "Q = I t",
    vars: [v("Q", "charge", "charge"), v("I", "current", "current"), v("t", "time", "time", { sign: "pos" })],
    solve: { Q: ["I * t", (x) => x.I * x.t], I: ["Q / t", (x) => x.Q / x.t], t: ["Q / I", (x) => x.Q / x.I] },
    terms: [{ Q: 1 }, { I: 1, t: 1 }],
    forward: "Q",
  },
  {
    id: "resistivity",
    eq: "R = rho L / A",
    vars: [
      v("R", "resistance", "resistance", { sign: "nonneg" }),
      v("rho", "resistivity", "resistivity", { sign: "pos" }),
      v("L", "length", "length", { sign: "pos" }),
      v("A", "area", "area", { sign: "pos" }),
    ],
    solve: {
      R: ["rho * L / A", (x) => (x.rho * x.L) / x.A],
      rho: ["R * A / L", (x) => (x.R * x.A) / x.L],
      L: ["R * A / rho", (x) => (x.R * x.A) / x.rho],
      A: ["rho * L / R", (x) => (x.rho * x.L) / x.R],
    },
    terms: [{ R: 1 }, { rho: 1, L: 1, A: -1 }],
    forward: "R",
  },
  {
    id: "capacitor",
    eq: "Q = C V",
    vars: [v("Q", "charge", "charge"), v("C", "capacitance", "capacitance", { sign: "pos" }), v("V", "voltage", "voltage")],
    solve: { Q: ["C * V", (x) => x.C * x.V], C: ["Q / V", (x) => x.Q / x.V], V: ["Q / C", (x) => x.Q / x.C] },
    terms: [{ Q: 1 }, { C: 1, V: 1 }],
    forward: "Q",
  },
  {
    id: "wave",
    eq: "v = f λ",
    vars: [v("v", "waveSpeed", "speed"), v("f", "frequency", "frequency", { sign: "pos" }), v("lambda", "wavelength", "length", { sign: "pos" })],
    solve: { v: ["f * lambda", (x) => x.f * x.lambda], f: ["v / lambda", (x) => x.v / x.lambda], lambda: ["v / f", (x) => x.v / x.f] },
    terms: [{ v: 1 }, { f: 1, lambda: 1 }],
    forward: "v",
  },
  {
    id: "period",
    eq: "f = 1 / T",
    vars: [v("f", "frequency", "frequency", { sign: "pos" }), v("T", "period", "time", { sign: "pos", aliases: ["t"] })],
    solve: { f: ["1 / T", (x) => 1 / x.T], T: ["1 / f", (x) => 1 / x.f] },
    terms: [{ f: 1 }, { T: -1 }],
    forward: "f",
  },
  {
    id: "photon",
    eq: "E = h f",
    vars: [
      v("E", "photonEnergy", "energy", { sign: "pos" }),
      v("h", "planck", "planck", { default: 6.62607015e-34 }),
      v("f", "frequency", "frequency", { sign: "pos" }),
    ],
    solve: { E: ["h * f", (x) => x.h * x.f], f: ["E / h", (x) => x.E / x.h], h: ["E / f", (x) => x.E / x.f] },
    terms: [{ E: 1 }, { h: 1, f: 1 }],
    forward: "E",
  },
  {
    id: "heat",
    eq: "Q = m c dT",
    vars: [
      v("Q", "heat", "energy"),
      v("m", "mass", "mass", { sign: "pos" }),
      v("c", "specificHeat", "specificHeat", { sign: "pos" }),
      v("dT", "tempChange", "temperature", { delta: true, aliases: ["T"] }),
    ],
    solve: {
      Q: ["m * c * dT", (x) => x.m * x.c * x.dT],
      m: ["Q / (c * dT)", (x) => x.Q / (x.c * x.dT)],
      c: ["Q / (m * dT)", (x) => x.Q / (x.m * x.dT)],
      dT: ["Q / (m * c)", (x) => x.Q / (x.m * x.c)],
    },
    terms: [{ Q: 1 }, { m: 1, c: 1, dT: 1 }],
    forward: "Q",
  },
  {
    id: "latent",
    eq: "Q = m L",
    vars: [v("Q", "heat", "energy"), v("m", "mass", "mass", { sign: "pos" }), v("L", "latentHeat", "latentHeat", { sign: "pos" })],
    solve: { Q: ["m * L", (x) => x.m * x.L], m: ["Q / L", (x) => x.Q / x.L], L: ["Q / m", (x) => x.Q / x.m] },
    terms: [{ Q: 1 }, { m: 1, L: 1 }],
    forward: "Q",
  },
  {
    id: "density",
    eq: "rho = m / V",
    vars: [v("rho", "density", "density", { sign: "pos" }), v("m", "mass", "mass", { sign: "pos" }), v("V", "volume", "volume", { sign: "pos" })],
    solve: { rho: ["m / V", (x) => x.m / x.V], m: ["rho * V", (x) => x.rho * x.V], V: ["m / rho", (x) => x.m / x.rho] },
    terms: [{ rho: 1 }, { m: 1, V: -1 }],
    forward: "rho",
  },
  {
    id: "hydro",
    eq: "P = rho g h",
    vars: [v("P", "pressure", "pressure"), v("rho", "fluidDensity", "density", { sign: "pos" }), G, v("h", "height", "length", { sign: "pos" })],
    solve: {
      P: ["rho * g * h", (x) => x.rho * x.g * x.h],
      rho: ["P / (g * h)", (x) => x.P / (x.g * x.h)],
      g: ["P / (rho * h)", (x) => x.P / (x.rho * x.h)],
      h: ["P / (rho * g)", (x) => x.P / (x.rho * x.g)],
    },
    terms: [{ P: 1 }, { rho: 1, g: 1, h: 1 }],
    forward: "P",
  },
  {
    id: "buoyancy",
    eq: "F = rho g V",
    vars: [v("F", "buoyantForce", "force"), v("rho", "fluidDensity", "density", { sign: "pos" }), G, v("V", "displacedVolume", "volume", { sign: "pos" })],
    solve: {
      F: ["rho * g * V", (x) => x.rho * x.g * x.V],
      rho: ["F / (g * V)", (x) => x.F / (x.g * x.V)],
      g: ["F / (rho * V)", (x) => x.F / (x.rho * x.V)],
      V: ["F / (rho * g)", (x) => x.F / (x.rho * x.g)],
    },
    terms: [{ F: 1 }, { rho: 1, g: 1, V: 1 }],
    forward: "F",
  },
  {
    id: "idealgas",
    eq: "P V = n R T",
    vars: [
      v("P", "pressure", "pressure", { sign: "pos" }),
      v("V", "volume", "volume", { sign: "pos" }),
      v("n", "amount", "amount", { sign: "pos" }),
      v("T", "temperature", "temperature", { sign: "pos" }),
      v("R", "gasConstant", "gasConstant", { default: 8.314462618 }),
    ],
    solve: {
      P: ["n * R * T / V", (x) => (x.n * x.R * x.T) / x.V],
      V: ["n * R * T / P", (x) => (x.n * x.R * x.T) / x.P],
      n: ["P * V / (R * T)", (x) => (x.P * x.V) / (x.R * x.T)],
      T: ["P * V / (n * R)", (x) => (x.P * x.V) / (x.n * x.R)],
      R: ["P * V / (n * T)", (x) => (x.P * x.V) / (x.n * x.T)],
    },
    terms: [{ P: 1, V: 1 }, { n: 1, R: 1, T: 1 }],
    forward: "P",
  },
  {
    id: "moles",
    eq: "n = m / M",
    vars: [v("n", "amount", "amount", { sign: "pos" }), v("m", "mass", "mass", { sign: "pos" }), v("M", "molarMass", "molarMass", { sign: "pos" })],
    solve: { n: ["m / M", (x) => x.m / x.M], m: ["n * M", (x) => x.n * x.M], M: ["m / n", (x) => x.m / x.n] },
    terms: [{ n: 1 }, { m: 1, M: -1 }],
    forward: "n",
  },
  {
    id: "molarity",
    eq: "c = n / V",
    vars: [v("c", "molarConc", "molarConc", { sign: "pos" }), v("n", "amount", "amount", { sign: "pos" }), v("V", "volume", "volume", { sign: "pos" })],
    solve: { c: ["n / V", (x) => x.n / x.V], n: ["c * V", (x) => x.c * x.V], V: ["n / c", (x) => x.n / x.c] },
    terms: [{ c: 1 }, { n: 1, V: -1 }],
    forward: "c",
  },
  {
    id: "percent",
    eq: "part = p x whole",
    vars: [
      v("part", "part", "none", { rank: 1 }),
      v("p", "percent", "none", { pct: true, show: { unit: "%", scale: 0.01 } }),
      v("whole", "whole", "none", { rank: 2 }),
    ],
    solve: { part: ["p * whole", (x) => x.p * x.whole], p: ["part / whole", (x) => x.part / x.whole], whole: ["part / p", (x) => x.part / x.p] },
    terms: [{ part: 1 }, { p: 1, whole: 1 }],
    forward: "part",
    cues: ["percent", "percentage", "per cent", "%", "pratishat"],
  },
  {
    id: "discount",
    eq: "sale = price x (1 - d)",
    vars: [
      v("sale", "salePrice", "money", { sign: "nonneg" }),
      v("price", "originalPrice", "money", { sign: "pos" }),
      v("d", "discount", "none", { pct: true, show: { unit: "%", scale: 0.01 } }),
    ],
    solve: {
      sale: ["price * (1 - d)", (x) => x.price * (1 - x.d)],
      price: ["sale / (1 - d)", (x) => x.sale / (1 - x.d)],
      d: ["1 - sale / price", (x) => 1 - x.sale / x.price],
    },
    terms: [{ sale: 1 }, { price: 1 }],
    forward: "sale",
    cues: ["discount", "sale", "off", "reduction", "chhoot"],
  },
  {
    id: "interest",
    eq: "I = P r t",
    vars: [
      v("I", "interest", "money", { sign: "nonneg" }),
      v("P", "principal", "money", { sign: "pos" }),
      v("r", "interestRate", "none", { pct: true, show: { unit: "%", scale: 0.01 } }),
      v("t", "years", "none", { asCount: YEAR, sign: "nonneg", show: { unit: "years", scale: 1 } }),
    ],
    solve: {
      I: ["P * r * t", (x) => x.P * x.r * x.t],
      P: ["I / (r * t)", (x) => x.I / (x.r * x.t)],
      r: ["I / (P * t)", (x) => x.I / (x.P * x.t)],
      t: ["I / (P * r)", (x) => x.I / (x.P * x.r)],
    },
    terms: [{ I: 1 }, { P: 1 }],
    forward: "I",
    cues: ["interest", "principal", "byaj"],
  },
  {
    id: "unitprice",
    eq: "price = total / n",
    vars: [
      v("price", "unitPrice", "unitPrice", { sign: "pos" }),
      v("total", "totalCost", "money", { sign: "pos" }),
      v("n", "quantity", "none", { sign: "pos" }),
    ],
    solve: { price: ["total / n", (x) => x.total / x.n], total: ["price * n", (x) => x.price * x.n], n: ["total / price", (x) => x.total / x.price] },
    terms: [{ price: 1 }, { total: 1 }],
    forward: "price",
    cues: ["each", "per", "price", "cost", "costs", "total", "one"],
  },
  {
    id: "circle_area",
    eq: "A = pi r^2",
    vars: [v("A", "area", "area", { sign: "pos" }), v("r", "radius", "length", { sign: "pos" })],
    solve: { A: ["pi * r^2", (x) => Math.PI * x.r * x.r], r: ["sqrt(A / pi)", (x) => Math.sqrt(x.A / Math.PI)] },
    terms: [{ A: 1 }, { r: 2 }],
    forward: "A",
  },
  {
    id: "circumference",
    eq: "C = 2 pi r",
    vars: [v("C", "circumference", "length", { sign: "pos" }), v("r", "radius", "length", { sign: "pos" })],
    solve: { C: ["2 * pi * r", (x) => TWO_PI * x.r], r: ["C / (2 * pi)", (x) => x.C / TWO_PI] },
    terms: [{ C: 1 }, { r: 1 }],
    forward: "C",
  },
  {
    id: "pendulum",
    eq: "T = 2 pi sqrt(L / g)",
    vars: [v("T", "period", "time", { sign: "pos" }), v("L", "length", "length", { sign: "pos" }), G],
    solve: {
      T: ["2 * pi * sqrt(L / g)", (x) => TWO_PI * Math.sqrt(x.L / x.g)],
      L: ["g * (T / (2 * pi))^2", (x) => x.g * (x.T / TWO_PI) ** 2],
      g: ["L * (2 * pi / T)^2", (x) => x.L * (TWO_PI / x.T) ** 2],
    },
    terms: [{ T: 2 }, { L: 1, g: -1 }],
    forward: "T",
  },
];

export function formulaById(id: string): Formula | undefined {
  return FORMULAS.find((f) => f.id === id);
}

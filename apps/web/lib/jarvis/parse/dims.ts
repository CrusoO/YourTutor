/**
 * Dimension vectors: exponents of [length, mass, time, current, temperature, amount, currency].
 * Everything in the core area checks units by comparing these vectors, never by comparing unit names.
 */
export type Dim = readonly [number, number, number, number, number, number, number];

export const dim = (L = 0, M = 0, T = 0, I = 0, K = 0, N = 0, C = 0): Dim => [L, M, T, I, K, N, C];

export const NONE: Dim = dim();

export const DIMS = {
  none: NONE,
  length: dim(1),
  mass: dim(0, 1),
  time: dim(0, 0, 1),
  current: dim(0, 0, 0, 1),
  temperature: dim(0, 0, 0, 0, 1),
  amount: dim(0, 0, 0, 0, 0, 1),
  money: dim(0, 0, 0, 0, 0, 0, 1),
  speed: dim(1, 0, -1),
  accel: dim(1, 0, -2),
  force: dim(1, 1, -2),
  energy: dim(2, 1, -2),
  power: dim(2, 1, -3),
  voltage: dim(2, 1, -3, -1),
  resistance: dim(2, 1, -3, -2),
  pressure: dim(-1, 1, -2),
  density: dim(-3, 1),
  charge: dim(0, 0, 1, 1),
  frequency: dim(0, 0, -1),
  volume: dim(3),
  area: dim(2),
  momentum: dim(1, 1, -1),
  springK: dim(0, 1, -2),
  specificHeat: dim(2, 0, -2, 0, -1),
  latentHeat: dim(2, 0, -2),
  molarMass: dim(0, 1, 0, 0, 0, -1),
  molarConc: dim(-3, 0, 0, 0, 0, 1),
  resistivity: dim(3, 1, -3, -2),
  capacitance: dim(-2, -1, 4, 2),
  planck: dim(2, 1, -1),
  gasConstant: dim(2, 1, -2, 0, -1, -1),
  unitPrice: dim(0, 0, 0, 0, 0, 0, 1),
} as const satisfies Record<string, Dim>;

export type DimKey = keyof typeof DIMS;

export const dimEq = (a: Dim, b: Dim): boolean => a.every((x, i) => x === b[i]);
export const dimMul = (a: Dim, b: Dim): Dim => a.map((x, i) => x + b[i]) as unknown as Dim;
export const dimPow = (a: Dim, n: number): Dim => a.map((x) => x * n) as unknown as Dim;
export const dimDiv = (a: Dim, b: Dim): Dim => dimMul(a, dimPow(b, -1));

const SI_TEXT: [DimKey, string][] = [
  ["length", "m"],
  ["mass", "kg"],
  ["time", "s"],
  ["speed", "m/s"],
  ["accel", "m/s^2"],
  ["force", "N"],
  ["energy", "J"],
  ["power", "W"],
  ["voltage", "V"],
  ["current", "A"],
  ["resistance", "ohm"],
  ["pressure", "Pa"],
  ["temperature", "K"],
  ["density", "kg/m^3"],
  ["charge", "C"],
  ["frequency", "Hz"],
  ["volume", "m^3"],
  ["area", "m^2"],
  ["amount", "mol"],
  ["momentum", "kg*m/s"],
  ["springK", "N/m"],
  ["specificHeat", "J/(kg*K)"],
  ["latentHeat", "J/kg"],
  ["molarMass", "kg/mol"],
  ["molarConc", "mol/m^3"],
  ["resistivity", "ohm*m"],
  ["capacitance", "F"],
  ["planck", "J*s"],
  ["gasConstant", "J/(mol*K)"],
];

const BASE_NAMES = ["m", "kg", "s", "A", "K", "mol", "money"];

/** Canonical SI unit text for a dimension ("" for a plain number). */
export function unitText(d: Dim): string {
  if (dimEq(d, NONE)) return "";
  for (const [k, t] of SI_TEXT) if (dimEq(DIMS[k], d)) return t;
  const parts: string[] = [];
  d.forEach((e, i) => {
    if (e !== 0) parts.push(e === 1 ? BASE_NAMES[i] : `${BASE_NAMES[i]}^${e}`);
  });
  return parts.join("*");
}

import { DIMS, NONE, dimMul, dimPow, unitText, type Dim } from "./dims";

/**
 * Unit table and unit reader. Every unit is a dimension vector plus a factor to SI (and an offset for temperature
 * scales). Case matters for symbols (M is molar, m is metre; mW is milli-, MW is mega-), with a lower-case fallback
 * for people who type everything in lower case. Words are matched in lower case.
 */
export interface UnitAlt {
  dim: Dim;
  factor: number; // value_si = value * factor + offset
  offset: number;
  unit: string; // canonical SI unit text of the dimension
  percent?: boolean;
}

interface Def {
  dim: Dim;
  f: number;
  off?: number;
  prefix?: boolean;
  percent?: boolean;
}

const D = DIMS;

/** Exact symbols (case sensitive). */
const SYMBOLS: Record<string, Def> = {
  m: { dim: D.length, f: 1, prefix: true },
  g: { dim: D.mass, f: 1e-3, prefix: true },
  s: { dim: D.time, f: 1, prefix: true },
  A: { dim: D.current, f: 1, prefix: true },
  K: { dim: D.temperature, f: 1 },
  C: { dim: D.charge, f: 1, prefix: true },
  mol: { dim: D.amount, f: 1, prefix: true },
  N: { dim: D.force, f: 1, prefix: true },
  J: { dim: D.energy, f: 1, prefix: true },
  W: { dim: D.power, f: 1, prefix: true },
  V: { dim: D.voltage, f: 1, prefix: true },
  Pa: { dim: D.pressure, f: 1, prefix: true },
  Hz: { dim: D.frequency, f: 1, prefix: true },
  F: { dim: D.capacitance, f: 1, prefix: true },
  "Ω": { dim: D.resistance, f: 1, prefix: true },
  ohm: { dim: D.resistance, f: 1, prefix: true },
  Ohm: { dim: D.resistance, f: 1, prefix: true },
  L: { dim: D.volume, f: 1e-3, prefix: true },
  l: { dim: D.volume, f: 1e-3, prefix: true },
  cc: { dim: D.volume, f: 1e-6 },
  eV: { dim: D.energy, f: 1.602176634e-19, prefix: true },
  Wh: { dim: D.energy, f: 3600, prefix: true },
  cal: { dim: D.energy, f: 4.184, prefix: true },
  Cal: { dim: D.energy, f: 4184 },
  bar: { dim: D.pressure, f: 1e5, prefix: true },
  atm: { dim: D.pressure, f: 101325 },
  mmHg: { dim: D.pressure, f: 133.322387415 },
  torr: { dim: D.pressure, f: 133.322368421 },
  psi: { dim: D.pressure, f: 6894.757293168 },
  hp: { dim: D.power, f: 745.69987158227 },
  ft: { dim: D.length, f: 0.3048 },
  lb: { dim: D.mass, f: 0.45359237 },
  lbs: { dim: D.mass, f: 0.45359237 },
  oz: { dim: D.mass, f: 0.028349523125 },
  min: { dim: D.time, f: 60 },
  h: { dim: D.time, f: 3600 },
  hr: { dim: D.time, f: 3600 },
  hrs: { dim: D.time, f: 3600 },
  sec: { dim: D.time, f: 1 },
  yr: { dim: D.time, f: 31557600 },
  yrs: { dim: D.time, f: 31557600 },
  kmph: { dim: D.speed, f: 1 / 3.6 },
  kph: { dim: D.speed, f: 1 / 3.6 },
  kmh: { dim: D.speed, f: 1 / 3.6 },
  mph: { dim: D.speed, f: 0.44704 },
  rpm: { dim: D.frequency, f: 1 / 60 },
  "°C": { dim: D.temperature, f: 1, off: 273.15 },
  degC: { dim: D.temperature, f: 1, off: 273.15 },
  "°F": { dim: D.temperature, f: 5 / 9, off: 255.37222222222223 },
  degF: { dim: D.temperature, f: 5 / 9, off: 255.37222222222223 },
  "°K": { dim: D.temperature, f: 1 },
  "%": { dim: NONE, f: 0.01, percent: true },
  $: { dim: D.money, f: 1 },
  "€": { dim: D.money, f: 1 },
  "£": { dim: D.money, f: 1 },
  "₹": { dim: D.money, f: 1 },
  "¥": { dim: D.money, f: 1 },
  Rs: { dim: D.money, f: 1 },
  M: { dim: D.molarConc, f: 1000, prefix: true }, // mol per litre, in mol/m^3
};

const INCH: Def = { dim: D.length, f: 0.0254 };
const MILE: Def = { dim: D.length, f: 1609.344 };
const YARD: Def = { dim: D.length, f: 0.9144 };
const TONNE: Def = { dim: D.mass, f: 1000 };
const DAY: Def = { dim: D.time, f: 86400 };
const WEEK: Def = { dim: D.time, f: 604800 };
const KNOT: Def = { dim: D.speed, f: 1852 / 3600 };
const COULOMB: Def = { dim: D.charge, f: 1 };
const HECTARE: Def = { dim: D.area, f: 1e4 };
const ACRE: Def = { dim: D.area, f: 4046.8564224 };
const KWH: Def = { dim: D.energy, f: 3.6e6 };

/** Lower-case words and plurals. Prefix words (kilo, milli ...) are tried in front of these by the reader. */
const WORDS: Record<string, Def> = {
  metre: SYMBOLS.m, metres: SYMBOLS.m, meter: SYMBOLS.m, meters: SYMBOLS.m,
  gram: SYMBOLS.g, grams: SYMBOLS.g, gramme: SYMBOLS.g, grammes: SYMBOLS.g, gm: SYMBOLS.g, gms: SYMBOLS.g,
  second: SYMBOLS.s, seconds: SYMBOLS.s, secs: SYMBOLS.s,
  ampere: SYMBOLS.A, amperes: SYMBOLS.A, amp: SYMBOLS.A, amps: SYMBOLS.A,
  kelvin: SYMBOLS.K, kelvins: SYMBOLS.K,
  mole: SYMBOLS.mol, moles: SYMBOLS.mol,
  newton: SYMBOLS.N, newtons: SYMBOLS.N,
  joule: SYMBOLS.J, joules: SYMBOLS.J,
  watt: SYMBOLS.W, watts: SYMBOLS.W,
  volt: SYMBOLS.V, volts: SYMBOLS.V,
  pascal: SYMBOLS.Pa, pascals: SYMBOLS.Pa,
  hertz: SYMBOLS.Hz,
  farad: SYMBOLS.F, farads: SYMBOLS.F,
  ohms: SYMBOLS.ohm,
  litre: SYMBOLS.L, litres: SYMBOLS.L, liter: SYMBOLS.L, liters: SYMBOLS.L,
  electronvolt: SYMBOLS.eV,
  calorie: SYMBOLS.cal, calories: SYMBOLS.cal,
  kilocalorie: SYMBOLS.Cal, kilocalories: SYMBOLS.Cal,
  atmosphere: SYMBOLS.atm, atmospheres: SYMBOLS.atm, atms: SYMBOLS.atm,
  horsepower: SYMBOLS.hp,
  foot: SYMBOLS.ft, feet: SYMBOLS.ft,
  inch: INCH, inches: INCH,
  mile: MILE, miles: MILE,
  yard: YARD, yards: YARD,
  kilo: SYMBOLS.kg ?? { dim: D.mass, f: 1 }, kilos: { dim: D.mass, f: 1 },
  pound: SYMBOLS.lb, pounds: SYMBOLS.lb,
  ounce: SYMBOLS.oz, ounces: SYMBOLS.oz,
  tonne: TONNE, tonnes: TONNE,
  minute: SYMBOLS.min, minutes: SYMBOLS.min, mins: SYMBOLS.min,
  hour: SYMBOLS.h, hours: SYMBOLS.h,
  // Hinglish and Hindi unit words: recognition data only, drafts for reviewers.
  ghanta: SYMBOLS.h, ghante: SYMBOLS.h, ghanton: SYMBOLS.h, "घंटा": SYMBOLS.h, "घंटे": SYMBOLS.h,
  "मिनट": SYMBOLS.min, "मीटर": SYMBOLS.m, "किलोमीटर": SYMBOLS.km,
  day: DAY, days: DAY,
  week: WEEK, weeks: WEEK,
  month: { dim: D.time, f: 2629800 }, months: { dim: D.time, f: 2629800 },
  year: SYMBOLS.yr, years: SYMBOLS.yr,
  knot: KNOT, knots: KNOT,
  celsius: SYMBOLS.degC, centigrade: SYMBOLS.degC, "degrees celsius": SYMBOLS.degC, "degree celsius": SYMBOLS.degC,
  "deg celsius": SYMBOLS.degC, "deg c": SYMBOLS.degC, "degrees c": SYMBOLS.degC, "degree c": SYMBOLS.degC,
  fahrenheit: SYMBOLS.degF, "degrees fahrenheit": SYMBOLS.degF, "degree fahrenheit": SYMBOLS.degF,
  "deg f": SYMBOLS.degF, "degrees f": SYMBOLS.degF,
  coulomb: COULOMB, coulombs: COULOMB,
  percent: SYMBOLS["%"], "per cent": SYMBOLS["%"], pct: SYMBOLS["%"],
  dollar: SYMBOLS.$, dollars: SYMBOLS.$, euro: SYMBOLS["€"], euros: SYMBOLS["€"], rs: SYMBOLS.Rs,
  hectare: HECTARE, hectares: HECTARE,
  acre: ACRE, acres: ACRE,
  ah: { dim: D.charge, f: 3600 },
  mah: { dim: D.charge, f: 3.6 },
  "g/cc": { dim: D.density, f: 1000 },
  "kilowatt hour": KWH, "kilowatt hours": KWH, "kilowatt-hour": KWH, "kilowatt-hours": KWH,
};

const PREFIX_SYMBOL: Record<string, number> = {
  T: 1e12, G: 1e9, M: 1e6, k: 1e3, h: 1e2, c: 1e-2, d: 1e-1, m: 1e-3, u: 1e-6, "µ": 1e-6, "μ": 1e-6, n: 1e-9, p: 1e-12,
};
const PREFIX_WORD: Record<string, number> = {
  tera: 1e12, giga: 1e9, mega: 1e6, kilo: 1e3, hecto: 1e2, centi: 1e-2, deci: 1e-1, milli: 1e-3, micro: 1e-6, nano: 1e-9, pico: 1e-12,
};
/** "h", "d" and "c" only go in front of a few bases (cm, dm, dL, hPa ...). */
const SMALL_PREFIX_OK = new Set(["m", "L", "l", "Pa", "bar", "g"]);

/** Lower-case overrides: for people who type in lower case, the large prefix is the likelier meaning for these. */
const LOWER_OVERRIDES: Record<string, Def> = {
  mpa: { dim: D.pressure, f: 1e6 },
  mhz: { dim: D.frequency, f: 1e6 },
  ghz: { dim: D.frequency, f: 1e9 },
  mj: { dim: D.energy, f: 1e6 },
  mev: { dim: D.energy, f: 1.602176634e-13 },
  gj: { dim: D.energy, f: 1e9 },
  gw: { dim: D.power, f: 1e9 },
  mohm: { dim: D.resistance, f: 1e6 },
};

let lowerCache: Map<string, Def> | null = null;
function lowerTable(): Map<string, Def> {
  if (lowerCache) return lowerCache;
  const t = new Map<string, Def>();
  const skip = new Set(["a", "k", "f", "c", "m", "$", "%"]);
  for (const [sym, def] of Object.entries(SYMBOLS)) {
    const key = sym.toLowerCase();
    if (key === "m" || skip.has(key) || sym === "M") continue;
    if (!t.has(key)) t.set(key, def);
  }
  for (const [sym, def] of Object.entries(SYMBOLS)) {
    if (!def.prefix || sym === "M") continue;
    for (const p of ["m", "k", "u", "n", "p", "c", "M", "G", "T"]) {
      const key = (p + sym).toLowerCase();
      if (!t.has(key)) t.set(key, { dim: def.dim, f: def.f * PREFIX_SYMBOL[p] });
    }
  }
  for (const [k, v] of Object.entries(LOWER_OVERRIDES)) t.set(k, v);
  lowerCache = t;
  return t;
}

function scaled(def: Def, p: number): Def {
  return { dim: def.dim, f: def.f * p, off: def.off, percent: def.percent };
}

function withPrefixSymbol(token: string): Def | null {
  if (token.length < 2) return null;
  const pf = PREFIX_SYMBOL[token[0]];
  if (pf === undefined) return null;
  const rest = token.slice(1);
  const base = SYMBOLS[rest];
  if (!base || !base.prefix) return null;
  if ((token[0] === "h" || token[0] === "d" || token[0] === "c") && !SMALL_PREFIX_OK.has(rest)) return null;
  return scaled(base, pf);
}

function withPrefixWord(token: string): Def | null {
  for (const [w, pf] of Object.entries(PREFIX_WORD)) {
    if (!token.startsWith(w) || token.length === w.length) continue;
    const base = WORDS[token.slice(w.length)];
    if (base) return scaled(base, pf);
  }
  return null;
}

function resolveAtom(token: string): Def | null {
  if (!token) return null;
  const exact = SYMBOLS[token];
  if (exact) return exact;
  const lower = token.toLowerCase();
  return WORDS[lower] ?? withPrefixSymbol(token) ?? withPrefixWord(lower) ?? lowerTable().get(lower) ?? null;
}

interface Part {
  def: Def;
  exp: number;
}

function parseAtomToken(raw: string, baseExp: number): Part | null {
  let token = raw;
  let exp = baseExp;
  const caret = /^(.*?)\^\(?(-?\d+)\)?$/.exec(token);
  if (caret) {
    token = caret[1];
    exp *= Number(caret[2]);
  }
  const direct = resolveAtom(token);
  if (direct && (caret || !/\d$/.test(token))) return { def: direct, exp };
  const tail = /^(.*[A-Za-zµμΩ])(\d)$/.exec(token);
  if (tail) {
    const d2 = resolveAtom(tail[1]);
    if (d2) return { def: d2, exp: exp * Number(tail[2]) };
  }
  return direct ? { def: direct, exp } : null;
}

function mk(def: Def): UnitAlt {
  return { dim: def.dim, factor: def.f, offset: def.off ?? 0, unit: unitText(def.dim), percent: def.percent };
}

/** Turns "km/h", "m/s^2", "kg per m^3", "sq m" ... into one unit, or null. "C" alone is ambiguous: coulomb or Celsius. */
export function readUnit(text: string): UnitAlt[] | null {
  let s = text.trim().replace(/[.,;:!?]+$/g, "").replace(/\s+/g, " ");
  while (s.endsWith(")") && (s.match(/\)/g) ?? []).length > (s.match(/\(/g) ?? []).length) s = s.slice(0, -1);
  if (!s || s.length > 40) return null;
  if (s === "C") return [mk(COULOMB), mk({ dim: D.temperature, f: 1, off: 273.15 })];
  const phrase = SYMBOLS[s] ?? WORDS[s.toLowerCase()];
  if (phrase) return [mk(phrase)];
  // "J/(kg K)", "J/(kg*K)" and "J/kg K" all mean J per kg per K.
  s = s.replace(/\/\(([^()]+)\)/g, (_m, inner: string) => "/" + inner.trim().replace(/[\s*]+/g, "/"));
  s = s.replace(/^([^\s/]+\/[^\s/]+) K$/, "$1/K");
  s = s.replace(/^(ohm|ohms|Ohm|Ω) m$/, "$1*m");
  let power = 1;
  const pre = /^(square|sq\.?|sqr|cubic|cu\.?)\s+(.+)$/i.exec(s);
  if (pre) {
    power = /^(square|sq|sqr)/i.test(pre[1]) ? 2 : 3;
    s = pre[2];
  }
  s = s
    .replace(/\s+per\s+/gi, "/")
    .replace(/\s*\/\s*/g, "/")
    .replace(/(?<=[A-Za-z])\.(?=[A-Za-z])/g, "*")
    .replace(/·/g, "*")
    .replace(/\s+(?=[A-Za-zµμΩ]+\^)/g, "*");
  if (/\s/.test(s)) return null;
  const groups = s.split("/");
  if (groups.some((g) => g === "") || groups.length > 3) return null;
  let dim: Dim = NONE;
  let factor = 1;
  let offset = 0;
  let percent = false;
  let atoms = 0;
  for (let gi = 0; gi < groups.length; gi++) {
    const sign = gi === 0 ? 1 : -1;
    for (const tok of groups[gi].split("*")) {
      const part = tok ? parseAtomToken(tok, power) : null;
      if (!part) return null;
      atoms++;
      const e = part.exp * sign;
      dim = dimMul(dim, dimPow(part.def.dim, e));
      factor *= Math.pow(part.def.f, e);
      if (part.def.off) {
        if (atoms === 1 && groups.length === 1 && e === 1) offset = part.def.off;
        else return null;
      }
      if (part.def.percent) percent = true;
    }
  }
  if (atoms > 1 && percent) return null;
  if (!Number.isFinite(factor) || factor === 0) return null;
  return [{ dim, factor, offset, unit: unitText(dim), percent: percent || undefined }];
}

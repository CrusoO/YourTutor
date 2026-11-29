import { describe, expect, it } from "vitest";
import { dimEq, DIMS } from "@/lib/jarvis/parse/dims";
import { fmt, close } from "@/lib/jarvis/parse/format";
import { readQuantities, siDelta, siValue } from "@/lib/jarvis/parse/quantities";
import { readUnit } from "@/lib/jarvis/parse/units";

function first(text: string) {
  const r = readQuantities(text);
  expect(r.length).toBeGreaterThan(0);
  return r[0];
}

describe("numbers", () => {
  const cases: [string, number][] = [
    ["5", 5],
    ["3.5", 3.5],
    [".5", 0.5],
    ["1,000", 1000],
    ["12,345,678", 12345678],
    ["1,00,000", 100000],
    ["3e8", 3e8],
    ["1.5e-3", 0.0015],
    ["3 x 10^8", 3e8],
    ["3x10^8", 3e8],
    ["6.02 × 10^23", 6.02e23],
    ["2 x 10^-3", 0.002],
    ["10^3", 1000],
    ["1/2", 0.5],
    ["3/4", 0.75],
    ["-7", -7],
    ["x = -2.5", -2.5],
    ["10⁹", 1e9],
  ];
  it.each(cases)("reads %s", (text, value) => {
    expect(first(text).raw).toBeCloseTo(value, 6);
    if (Math.abs(value) > 1e6) expect(first(text).raw / value).toBeCloseTo(1, 9);
  });

  it("reads a list of numbers apart", () => {
    expect(readQuantities("4, 8 and 15").map((r) => r.raw)).toEqual([4, 8, 15]);
  });
  it("treats a minus after a number as an operator", () => {
    expect(readQuantities("10-4").map((r) => r.raw)).toEqual([10, 4]);
  });
  it("ignores digits that belong to a name", () => {
    expect(readQuantities("m1 = 3 kg and v0 = 2 m/s").map((r) => r.raw)).toEqual([3, 2]);
  });
  it("skips a division by zero fraction", () => {
    expect(readQuantities("5/0").map((r) => Number.isFinite(r.raw))).toEqual([false]);
  });
});

describe("units to SI", () => {
  // [typed unit, dimension, factor to SI]
  const cases: [string, keyof typeof DIMS, number][] = [
    ["m", "length", 1],
    ["cm", "length", 0.01],
    ["mm", "length", 0.001],
    ["km", "length", 1000],
    ["kilometres", "length", 1000],
    ["metres", "length", 1],
    ["ft", "length", 0.3048],
    ["miles", "length", 1609.344],
    ["kg", "mass", 1],
    ["g", "mass", 0.001],
    ["mg", "mass", 1e-6],
    ["grams", "mass", 0.001],
    ["tonne", "mass", 1000],
    ["lb", "mass", 0.45359237],
    ["s", "time", 1],
    ["ms", "time", 0.001],
    ["min", "time", 60],
    ["hours", "time", 3600],
    ["h", "time", 3600],
    ["days", "time", 86400],
    ["km/h", "speed", 1 / 3.6],
    ["kmph", "speed", 1 / 3.6],
    ["m/s", "speed", 1],
    ["cm/s", "speed", 0.01],
    ["km per hour", "speed", 1 / 3.6],
    ["metres per second", "speed", 1],
    ["mph", "speed", 0.44704],
    ["m/s^2", "accel", 1],
    ["m/s2", "accel", 1],
    ["cm/s^2", "accel", 0.01],
    ["N", "force", 1],
    ["kN", "force", 1000],
    ["newtons", "force", 1],
    ["J", "energy", 1],
    ["kJ", "energy", 1000],
    ["kWh", "energy", 3.6e6],
    ["kwh", "energy", 3.6e6],
    ["cal", "energy", 4.184],
    ["kcal", "energy", 4184],
    ["eV", "energy", 1.602176634e-19],
    ["W", "power", 1],
    ["kW", "power", 1000],
    ["MW", "power", 1e6],
    ["mW", "power", 1e-3],
    ["hp", "power", 745.69987158227],
    ["V", "voltage", 1],
    ["mV", "voltage", 0.001],
    ["kV", "voltage", 1000],
    ["A", "current", 1],
    ["mA", "current", 0.001],
    ["ohm", "resistance", 1],
    ["Ω", "resistance", 1],
    ["kΩ", "resistance", 1000],
    ["Pa", "pressure", 1],
    ["kPa", "pressure", 1000],
    ["atm", "pressure", 101325],
    ["bar", "pressure", 1e5],
    ["K", "temperature", 1],
    ["kg/m^3", "density", 1],
    ["g/cm^3", "density", 1000],
    ["g/cc", "density", 1000],
    ["C", "charge", 1],
    ["mC", "charge", 0.001],
    ["Hz", "frequency", 1],
    ["kHz", "frequency", 1000],
    ["MHz", "frequency", 1e6],
    ["rpm", "frequency", 1 / 60],
    ["L", "volume", 0.001],
    ["mL", "volume", 1e-6],
    ["cm^3", "volume", 1e-6],
    ["cm3", "volume", 1e-6],
    ["m^3", "volume", 1],
    ["m^2", "area", 1],
    ["cm^2", "area", 1e-4],
    ["sq m", "area", 1],
    ["square metres", "area", 1],
    ["cubic cm", "volume", 1e-6],
    ["g/mol", "molarMass", 1e-3],
    ["mol/L", "molarConc", 1000],
    ["M", "molarConc", 1000],
    ["mol", "amount", 1],
    ["J/kg", "latentHeat", 1],
    ["J/(kg K)", "specificHeat", 1],
    ["J/kg/K", "specificHeat", 1],
    ["N/m", "springK", 1],
    ["F", "capacitance", 1],
    ["uF", "capacitance", 1e-6],
    ["$", "money", 1],
  ];
  it.each(cases)("%s", (unit, dim, factor) => {
    const alts = readUnit(unit);
    expect(alts, unit).not.toBeNull();
    expect(dimEq(alts![0].dim, DIMS[dim])).toBe(true);
    expect(alts![0].factor / factor).toBeCloseTo(1, 9);
  });

  it("percent is a fraction", () => {
    const r = first("20%");
    expect(r.alts[0].percent).toBe(true);
    expect(siValue(r, r.alts[0])).toBeCloseTo(0.2);
  });
  it("Celsius has an offset, a difference does not", () => {
    const r = first("20 °C");
    expect(siValue(r, r.alts[0])).toBeCloseTo(293.15);
    expect(siDelta(r, r.alts[0])).toBeCloseTo(20);
  });
  it("Fahrenheit converts", () => {
    const r = first("212 °F");
    expect(siValue(r, r.alts[0])).toBeCloseTo(373.15, 2);
  });
  it("a bare C is coulomb or Celsius", () => {
    const alts = readUnit("C")!;
    expect(alts).toHaveLength(2);
  });
  it("M is molar but m is metre", () => {
    expect(dimEq(readUnit("M")![0].dim, DIMS.molarConc)).toBe(true);
    expect(dimEq(readUnit("m")![0].dim, DIMS.length)).toBe(true);
  });
  it.each(["blah", "in", "a", "", "m in", "kg kg"])("does not read %j as a unit", (u) => {
    expect(readUnit(u)).toBeNull();
  });
});

describe("quantities in a sentence", () => {
  it("converts and keeps what was typed", () => {
    const r = readQuantities("A rod 30 cm long weighs 2 kg")[0];
    expect(r.shown).toBe("30 cm");
    expect(siValue(r, r.alts[0])).toBeCloseTo(0.3);
  });
  it("reads a symbol assignment", () => {
    const r = readQuantities("R = 4 ohm");
    expect(r[0].symbol).toBe("R");
  });
  it("reads a number glued to its unit", () => {
    const r = readQuantities("m=2kg v=3m/s");
    expect(r.map((x) => x.unitText)).toEqual(["kg", "m/s"]);
  });
  it("reads currency before the number", () => {
    const r = readQuantities("It costs $80 today")[0];
    expect(dimEq(r.alts[0].dim, DIMS.money)).toBe(true);
    expect(r.shown).toBe("$80");
  });
  it("labels the words before a number", () => {
    const r = readQuantities("the initial velocity 5 m/s")[0];
    expect(r.before.join(" ")).toContain("initial velocity");
  });
  it("a plain number has no unit", () => {
    const r = first("what is 7");
    expect(r.plain).toBe(true);
  });
  it("huge exponents do not become Infinity readings", () => {
    expect(readQuantities("1e999 m").map((r) => Number.isFinite(r.raw))).toEqual([false]);
  });
  it("very long input is cut, not crashed", () => {
    expect(() => readQuantities("5 m ".repeat(5000))).not.toThrow();
    expect(readQuantities("5 m ".repeat(5000)).length).toBeLessThanOrEqual(2000);
  });
});

describe("format", () => {
  it.each([
    [0, "0"],
    [1234.5678, "1235"],
    [0.00123456, "0.001235"],
    [3e8, "3 × 10^8"],
    [1.5e-9, "1.5 × 10^-9"],
    [-2.5, "-2.5"],
  ])("fmt(%s)", (x, s) => {
    expect(fmt(x)).toBe(s);
  });
  it("close", () => {
    expect(close(10, 10.04)).toBe(true);
    expect(close(10, 11)).toBe(false);
    expect(close(NaN, 1)).toBe(false);
  });
});

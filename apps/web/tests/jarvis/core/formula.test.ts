import { describe, expect, it } from "vitest";
import { copyTables } from "@/lib/jarvis/copy";
import { homogeneous } from "@/lib/jarvis/formula/check";
import { formulaCandidates, formulaFamily, matchFormulaId } from "@/lib/jarvis/families/formula";
import { CONCEPT_WORDS } from "@/lib/jarvis/lexicon/quantities";
import { FORMULAS } from "@/lib/jarvis/formula/table";
import type { Vals } from "@/lib/jarvis/formula/types";
import type { ParsedProblem } from "@/lib/jarvis/types";

function answer(p: ParsedProblem): number {
  const l = formulaFamily.lesson(p);
  return l.solution.answers[0].value;
}

describe("formula table", () => {
  it.each(FORMULAS.map((f) => [f.id, f] as const))("%s is dimensionally consistent", (_id, f) => {
    expect(homogeneous(f)).toBe(true);
  });

  it.each(FORMULAS.map((f) => [f.id, f] as const))("%s solves back and forth", (_id, f) => {
    const vals: Vals = {};
    f.vars.forEach((v, i) => {
      vals[v.sym] = v.default ?? 1.5 + i * 0.7;
    });
    vals[f.forward] = f.solve[f.forward][1](vals);
    for (const v of f.vars) {
      if (v.default !== undefined) continue;
      const again = f.solve[v.sym][1](vals);
      expect(again, `${f.id}.${v.sym}`).toBeCloseTo(vals[v.sym], 6);
    }
  });

  it.each(FORMULAS.map((f) => [f.id, f] as const))("%s uses known names and has copy", (_id, f) => {
    const t = copyTables();
    expect(t[`formula.${f.id}.title`]).toBeTruthy();
    expect(t[`formula.${f.id}.choice`]).toBeTruthy();
    for (const v of f.vars) {
      expect(CONCEPT_WORDS[v.concept], v.concept).toBeDefined();
      expect(t[`core.ask.${v.concept}`]).toBeTruthy();
      expect(t[`core.attempt.${v.concept}`]).toBeTruthy();
    }
  });

  it("has about forty formulas", () => {
    expect(FORMULAS.length).toBeGreaterThanOrEqual(40);
  });
});

describe("choosing the formula and solving", () => {
  // [text, formula id, unknown symbol, expected SI value]
  const cases: [string, string, string, number][] = [
    ["A car travels 100 m in 10 s. Find the speed.", "speed", "v", 10],
    ["What is the speed of a bike covering 36 km in 2 hours?", "speed", "v", 5],
    ["How far does a train going 20 m/s travel in 5 minutes?", "speed", "d", 6000],
    ["How long does it take to cover 90 km at 30 km/h?", "speed", "t", 10800],
    ["A car accelerates from 5 m/s to 25 m/s in 4 s. Find the acceleration.", "vu_at", "a", 5],
    ["initial velocity 10 m/s, acceleration 2 m/s^2, time 3 s. Find the final velocity", "vu_at", "v", 16],
    ["A car starts from rest and accelerates at 3 m/s^2 for 5 s. How far does it travel?", "suat", "s", 37.5],
    ["A ball is dropped from rest and falls 20 m with acceleration 10 m/s^2. Find the final speed.", "v2", "v", Math.sqrt(400)],
    ["A car comes to rest from 20 m/s in 5 s. Find the acceleration.", "vu_at", "a", -4],
    ["A 2 kg mass accelerates at 3 m/s^2. Find the force.", "newton2", "F", 6],
    ["A force of 20 N acts on a 4 kg block. What is the acceleration?", "newton2", "a", 5],
    ["m = 5 kg, a = 2 m/s^2. Find F", "newton2", "F", 10],
    ["What is the weight of a 50 kg person?", "weight", "W", 490],
    ["Find the mass of an object that weighs 98 N", "weight", "m", 10],
    ["Find the kinetic energy of a 2 kg mass moving at 3 m/s", "ke", "E", 9],
    ["A 1000 kg car moves at 72 km/h. Find its kinetic energy.", "ke", "E", 200000],
    ["What is the momentum of a 5 kg ball moving at 4 m/s?", "momentum", "p", 20],
    ["Find the potential energy of a 10 kg object at a height of 5 m", "pe", "E", 490],
    ["A 12 V battery drives a current of 2 A. Find the resistance.", "ohm", "R", 6],
    ["V = 12 V, R = 4 ohm. Find I", "ohm", "I", 3],
    ["A 230 V supply drives 5 A. Find the power.", "power_vi", "P", 1150],
    ["A heater uses 2000 J in 10 s. What is its power?", "power", "P", 200],
    ["A 60 W bulb is on for 2 hours. How much energy does it use?", "power", "E", 432000],
    ["A current of 2 A flows for 30 s. Find the charge.", "charge", "Q", 60],
    ["Find the heat needed to raise 2 kg of water by 10 K. Specific heat is 4200 J/(kg K).", "heat", "Q", 84000],
    ["How much heat is needed to warm 0.5 kg of water by 20 °C, c = 4200 J/kg/K?", "heat", "Q", 42000],
    ["Find the density of 500 g in a volume of 250 cm^3", "density", "rho", 2000],
    ["What is the pressure when 100 N acts on 0.5 m^2?", "pressure", "P", 200],
    ["A wave has frequency 50 Hz and wavelength 2 m. Find the wave speed.", "wave", "v", 100],
    ["Find the energy of a photon with frequency 5e14 Hz", "photon", "E", 6.62607015e-34 * 5e14],
    ["How many moles are in 36 g of water? The molar mass is 18 g/mol.", "moles", "n", 2],
    ["What is 20% of 50?", "percent", "part", 10],
    ["20 is what percent of 50?", "percent", "p", 0.4],
    ["A shirt costs $80 with a 25% discount. What is the sale price?", "discount", "sale", 60],
    ["Find the simple interest on $1000 at 5% for 3 years", "interest", "I", 150],
    ["5 pens cost $10. What is the price of one pen?", "unitprice", "price", 2],
    ["Find the average of 4, 8 and 15", "mean", "mean", 9],
    ["Find the average of 12 kg, 18 kg and 24 kg", "mean", "mean", 18],
    ["A pendulum has length 1 m. Find its period.", "pendulum", "T", 2 * Math.PI * Math.sqrt(1 / 9.8)],
    ["A circle has radius 3 m. Find the area.", "circle_area", "A", Math.PI * 9],
    ["Find the circumference of a circle with radius 7 cm", "circumference", "C", 2 * Math.PI * 0.07],
    ["A gas at 300 K and 100000 Pa has volume 0.02 m^3. How many moles are there?", "idealgas", "n", (100000 * 0.02) / (8.314462618 * 300)],
    ["A spring with spring constant 200 N/m is stretched 0.05 m. Find the force.", "hooke", "F", 10],
    ["Find the work done by a force of 30 N over 4 m", "work", "W", 120],
    ["Find the pressure at a depth of 10 m in water of density 1000 kg/m^3", "hydro", "P", 98000],
    ["A wire has resistivity 1.7e-8 ohm m, length 10 m and area 1e-6 m^2. Find the resistance.", "resistivity", "R", (1.7e-8 * 10) / 1e-6],
    ["Find the charge on a 2 F capacitor at 5 V", "capacitor", "Q", 10],
    ["Find the frequency if the period is 0.02 s", "period", "f", 50],
    ["Find the concentration of 0.5 mol in 2 L", "molarity", "c", 250],
    ["Find the heat to melt 2 kg with latent heat 334000 J/kg", "latent", "Q", 668000],
    ["Find the buoyant force on 0.002 m^3 submerged in a fluid of density 1000 kg/m^3", "buoyancy", "F", 19.6],
    ["A 2 kg mass moves in a circle of radius 4 m at 6 m/s. Find the force.", "centripetal", "F", 18],
    ["mass 5 kg force 10 N find acceleration", "newton2", "a", 2],
  ];
  it.each(cases)("%s", (text, id, unknown, value) => {
    const p = formulaFamily.match(text);
    expect(p, text).not.toBeNull();
    expect(p!.topic).toBe(id);
    expect(p!.unknown).toBe(unknown);
    expect(p!.missing).toEqual([]);
    const v = answer(p!);
    expect(v / value).toBeCloseTo(1, 6);
  });

  it("works when the typed units differ (cm and g)", () => {
    const p = formulaFamily.match("Find the density of an object with mass 500 g and volume 250 cm^3")!;
    expect(p.givens.find((g) => g.symbol === "m")!.value).toBeCloseTo(0.5);
    expect(answer(p)).toBeCloseTo(2000);
  });

  it("Hinglish and Devanagari question words", () => {
    const a = formulaFamily.match("ek car 100 m 10 s mein chalti hai, speed batao")!;
    expect(a.topic).toBe("speed");
    expect(answer(a)).toBeCloseTo(10);
    const b = formulaFamily.match("5 kg ka mass aur 2 m/s^2 acceleration hai, force nikalo")!;
    expect(b.topic).toBe("newton2");
    expect(answer(b)).toBeCloseTo(10);
  });

  it("asks for the missing number and then solves", () => {
    const p = formulaFamily.match("Find the force on a 5 kg mass")!;
    expect(p.topic).toBe("newton2");
    expect(p.missing.map((m) => m.key)).toEqual(["a"]);
    expect(() => formulaFamily.lesson(p)).toThrow();
    const done = formulaFamily.complete(p, "a", 3);
    expect(done.missing).toEqual([]);
    expect(answer(done)).toBe(15);
  });

  it("converts the follow-up number with the missing scale", () => {
    const p = formulaFamily.match("How long does it take at 5 m/s?")!;
    expect(p.missing[0].key).toBe("d");
    const done = formulaFamily.complete(p, "d", 200 * p.missing[0].scale);
    expect(answer(done)).toBe(40);
  });

  it("does not accept an impossible follow-up (negative mass)", () => {
    const p = formulaFamily.match("Find the force on a 5 kg mass")!;
    const same = formulaFamily.complete(p, "m", -1);
    expect(same.missing.length).toBe(p.missing.length);
  });

});

describe("ambiguity is returned, never guessed", () => {
  it("mass and speed alone could be energy or momentum", () => {
    const all = formulaCandidates("mass 2 kg velocity 3 m/s");
    const tie = String(all[0].problem.extra?.tie).split(",").sort();
    expect(tie).toEqual(["ke", "momentum"]);
  });
  it("voltage and current alone could be resistance or power", () => {
    const tie = String(formulaCandidates("12 V and 2 A")[0].problem.extra?.tie).split(",").sort();
    expect(tie).toEqual(["ohm", "power_vi"]);
  });
  it("a tap resolves it", () => {
    const p = matchFormulaId("mass 2 kg velocity 3 m/s", "ke")!;
    expect(p.topic).toBe("ke");
    expect(p.extra?.tie).toBeUndefined();
    expect(answer(p)).toBe(9);
    expect(answer(matchFormulaId("mass 2 kg velocity 3 m/s", "momentum")!)).toBe(6);
  });
  it("asking for one of them removes the tie", () => {
    const p = formulaFamily.match("mass 2 kg velocity 3 m/s, find the momentum")!;
    expect(p.extra?.tie).toBeUndefined();
    expect(p.topic).toBe("momentum");
  });
  it("two initial/final speeds without words use the order they were typed", () => {
    const p = formulaFamily.match("It speeds up from 2 m/s to 8 m/s in 3 s. Find the acceleration.")!;
    expect(answer(p)).toBeCloseTo(2);
  });
  it("labels beat order", () => {
    const p = formulaFamily.match("final velocity 8 m/s, initial velocity 2 m/s, time 3 s. Find the acceleration.")!;
    expect(answer(p)).toBeCloseTo(2);
  });
});

describe("units and dimensions", () => {
  it("a Celsius difference is not shifted", () => {
    const p = formulaFamily.match("Heat 3 kg of water (c = 4200 J/kg/K) by 5 °C. Find the heat.")!;
    expect(answer(p)).toBeCloseTo(3 * 4200 * 5);
  });
  it("an absolute Celsius temperature is shifted to kelvin", () => {
    const p = formulaFamily.match("A gas of 1 mol at 27 °C is in 0.025 m^3. Find the pressure.")!;
    expect(answer(p)).toBeCloseTo((8.314462618 * 300.15) / 0.025, 3);
  });
  it("plain numbers with no unit and no words are not enough", () => {
    expect(formulaFamily.match("5 and 3")).toBeNull();
    expect(formulaFamily.match("12")).toBeNull();
  });
  it("a number of the wrong kind does not fit", () => {
    expect(formulaFamily.match("Find the force on a 5 s")).toBeNull();
  });
  it("a different quantity than asked is rejected", () => {
    expect(formulaFamily.match("A 2 kg mass at 3 m/s. Find the resistance.")).toBeNull();
  });
});

describe("verification", () => {
  it("is verified only when the back-check and the unit check pass", () => {
    const l = formulaFamily.lesson(formulaFamily.match("A car travels 100 m in 10 s. Find the speed.")!);
    expect(l.solution.verified).toBe(true);
    expect(l.solution.checks.map((c) => c.id)).toEqual(["substitute_back", "units", "range"]);
  });
  it("a negative time answer is not verified", () => {
    const l = formulaFamily.lesson(formulaFamily.match("A car with initial speed 10 m/s and final speed 20 m/s decelerates at -2 m/s^2. Find the time.")!);
    expect(l.solution.verified).toBe(false);
  });
  it("the lesson is the same every time (pure)", () => {
    const p = formulaFamily.match("Find the kinetic energy of a 2 kg mass moving at 3 m/s")!;
    expect(JSON.stringify(formulaFamily.lesson(p))).toBe(JSON.stringify(formulaFamily.lesson(p)));
  });
});

describe("hostile input", () => {
  it.each([
    ["empty", ""],
    ["spaces", "     "],
    ["control", "\u0000\u0001\u0002"],
    ["only symbols", "!!! ??? ***"],
    ["emoji", "😀😀 5 😀"],
    ["division by zero", "A car travels 100 m in 0 s. Find the speed."],
    ["negative mass", "mass -5 kg acceleration 3 m/s^2 find the force"],
    ["zero mass", "mass 0 kg, velocity 3 m/s, find kinetic energy"],
    ["overflow", "A car travels 1e300 m in 1e-300 s. Find the speed."],
    ["huge exponent text", "mass 1e999 kg at 3 m/s find energy"],
    ["far too long", "a".repeat(5000)],
    ["too long with numbers", "5 m ".repeat(1000)],
  ])("returns null for %s", (_n, text) => {
    expect(formulaFamily.match(text)).toBeNull();
  });
  it("a huge but finite number still solves", () => {
    const p = formulaFamily.match("A light pulse travels 3e8 m in 1 s. Find the speed.")!;
    expect(answer(p)).toBe(3e8);
  });
  it("a negative velocity keeps its sign", () => {
    const p = formulaFamily.match("mass 2 kg velocity -3 m/s find the momentum")!;
    expect(answer(p)).toBe(-6);
  });
  it("a tiny number works", () => {
    const p = formulaFamily.match("A current of 1e-9 A flows for 1e-3 s. Find the charge.")!;
    expect(answer(p)).toBeCloseTo(1e-12, 20);
  });
  it("never throws on odd text", () => {
    for (const text of ["= = =", "5 m / / s", "((((", "3/0 kg", "1e5e5 m", "kg kg kg 5", "find find find", "? 5", "5 6 7 8 9 10 11 12 13 14 15 16 17 18 m"]) {
      expect(() => formulaFamily.match(text)).not.toThrow();
    }
  });
});

import { describe, expect, it } from "vitest";
import { applyLexicon, speakSymbols } from "@/lib/jarvis/ui/lexicon";
import { speakable } from "@/lib/jarvis/ui/voice";

describe("speakSymbols: chemistry", () => {
  it.each([
    ["Water is H2O.", "Water is H two O."],
    ["Carbon dioxide, CO2, is a gas.", "Carbon dioxide, C O two, is a gas."],
    ["Sulphuric acid is H2SO4.", "Sulphuric acid is H two S O four."],
    ["Table salt is NaCl.", "Table salt is N a C l."],
    ["Oxygen is O2 and nitrogen is N2.", "Oxygen is O two and nitrogen is N two."],
    ["Acids give H+ ions.", "Acids give H plus ions."],
    ["Bases give OH- ions.", "Bases give O H minus ions."],
    ["The ion Ca2+ matters.", "The ion C a two plus matters."],
  ])("says %s", (text, spoken) => expect(speakSymbols(text)).toBe(spoken));

  it("leaves ordinary words, grades and sums alone", () => {
    for (const t of ["HELLO there", "OK, NO problem", "I got an A+ today.", "5 + 3 = 8", "C++ is a language.", "HI there", "He said CO and NO."]) {
      expect(speakSymbols(t), t).toBe(t);
    }
  });
});

describe("speakSymbols: maths and symbols", () => {
  it.each([
    ["Half is 1/2 and a quarter is 1/4.", "Half is one half and a quarter is one quarter."],
    ["It is 3/4 full.", "It is three quarters full."],
    ["Mix 2/5 of it.", "Mix 2 over 5 of it."],
    ["The date is 12/05/2024.", "The date is 12/05/2024."],
    ["x^2 + y^3", "x squared + y cubed"],
    ["Area is π r^2.", "Area is  pi  r squared."],
    ["The angle θ is 30°.", "The angle  theta  is 30°."],
    ["About 50% is left.", "About 50 percent is left."],
    ["a ≤ b, e.g. 2 ≈ 2.0", "a  less than or equal to  b, for example 2  approximately  2.0"],
  ])("says %s", (text, spoken) => expect(speakSymbols(text)).toBe(spoken));
});

describe("speakable end to end", () => {
  it("reads a mixed science sentence the way a person would", () => {
    expect(speakable("Water is H2O and 1/2 of it is 30 cm deep, about 5 m/s^2.")).toBe(
      "Water is H two O and one half of it is 30 centimetres deep, about 5 metres per second squared.",
    );
    expect(speakable("Use 1/v = 1/f - 1/u for lenses.")).toBe("Use one over v equals one over f minus one over u for lenses.");
  });
});

describe("applyLexicon", () => {
  it("spells out acronyms for English and leaves other words alone", () => {
    expect(applyLexicon("DNA carries the code, pH shows acidity.", "en")).toBe("D N A carries the code, P H shows acidity.");
    expect(applyLexicon("DNA", "en-IN")).toBe("D N A");
    expect(applyLexicon("Many LEDs glow", "en")).toBe("Many LEDs glow");
  });
  it("does nothing for a language with no table yet", () => {
    expect(applyLexicon("DNA", "hi")).toBe("DNA");
  });
});

/**
 * How things are said aloud, for any topic. Two parts, both pure text rewriting that never touches what is shown on screen:
 *  - symbols: chemical formulas and ions, fractions, powers, Greek letters and maths signs;
 *  - the pronunciation lexicon: terms a voice often gets wrong, per language. Only entries a reviewer has approved belong in a
 *    language table; the English table below holds acronyms that are always spelled out.
 */
const DIGITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const digitWords = (d: string) => d.split("").map((c) => DIGITS[Number(c)] ?? c).join(" ");

const ELEMENTS = new Set(
  "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr".split(" "),
);
const FORMULAS_WITHOUT_DIGITS = new Set(["NaCl", "HCl", "NaOH", "KOH", "CaO", "KCl", "HF", "HBr", "MgO", "NaF", "KBr", "NaBr", "LiOH"]); // not CO, NO, HI, OH: they are also words
const SINGLE_WITH_DIGIT = new Set(["H2", "O2", "N2", "F2", "Cl2", "Br2", "I2", "O3", "P4", "S8"]);

/** "H2SO4" -> its elements and counts, or null when the token is not made only of real element symbols. */
function parseFormula(tok: string): Array<[string, string]> | null {
  const parts: Array<[string, string]> = [];
  const re = /([A-Z][a-z]?)(\d*)/y;
  let i = 0;
  while (i < tok.length) {
    re.lastIndex = i;
    const m = re.exec(tok);
    if (!m || m.index !== i || m[0] === "") return null;
    if (!ELEMENTS.has(m[1])) return null;
    parts.push([m[1], m[2]]);
    i = re.lastIndex;
  }
  return parts;
}

function spellFormula(parts: Array<[string, string]>): string {
  return parts.map(([sym, n]) => `${sym.split("").join(" ")}${n ? ` ${digitWords(n)}` : ""}`).join(" ");
}

function isFormula(tok: string): Array<[string, string]> | null {
  const parts = parseFormula(tok);
  if (!parts) return null;
  const hasDigit = /\d/.test(tok);
  if (parts.length === 1) return SINGLE_WITH_DIGIT.has(tok) ? parts : null;
  if (hasDigit || FORMULAS_WITHOUT_DIGITS.has(tok)) return parts;
  return null;
}

const GREEK: Record<string, string> = { π: "pi", θ: "theta", λ: "lambda", Δ: "delta", α: "alpha", β: "beta", γ: "gamma", μ: "mu", ρ: "rho", σ: "sigma", ω: "omega", φ: "phi", ε: "epsilon", Ω: "omega" };
const SIGNS: Array<[RegExp, string]> = [
  [/≈/g, " approximately "],
  [/≤/g, " less than or equal to "],
  [/≥/g, " greater than or equal to "],
  [/≠/g, " not equal to "],
  [/±/g, " plus or minus "],
  [/÷/g, " divided by "],
  [/×/g, " times "],
  [/√/g, " square root of "],
  [/∞/g, " infinity "],
  [/→/g, " gives "],
  [/(\d)\s*%/g, "$1 percent"],
];
const ABBREVIATIONS: Array<[RegExp, string]> = [
  [/\be\.g\./gi, "for example"],
  [/\bi\.e\./gi, "that is"],
  [/\bvs\.?(?=\s)/gi, "versus"],
  [/\betc\./gi, "and so on"],
];

/** Chemical formulas, ions, fractions and powers, Greek letters, signs. Order matters: ions before plain formulas. */
export function speakSymbols(text: string): string {
  let t = text;
  // ions such as H+, OH-, Na+, Ca2+: a formula, then a charge sign, then a space or punctuation (so "5 + 3" and "C++" are left alone)
  t = t.replace(/\b((?:[A-Z][a-z]?)+)(\d*)([+-])(?=[\s.,;:!?)]|$)/g, (m, core: string, n: string, sign: string) => {
    const parts = parseFormula(core);
    if (!parts) return m;
    const single = parts.length === 1;
    const spelled = spellFormula(parts) + (n && !single ? ` ${digitWords(n)}` : "");
    const charge = n && single ? ` ${digitWords(n)}` : "";
    return `${spelled}${charge} ${sign === "+" ? "plus" : "minus"}`;
  });
  t = t.replace(/\b[A-Z][A-Za-z0-9]*\b/g, (tok) => {
    const parts = isFormula(tok);
    return parts ? spellFormula(parts) : tok;
  });
  // fractions (not dates like 12/05/2024)
  t = t.replace(/(?<![\d/])(\d{1,3})\/(\d{1,3})(?![\d/])/g, (_m, a: string, b: string) => {
    const k = `${a}/${b}`;
    if (k === "1/2") return "one half";
    if (k === "1/4") return "one quarter";
    if (k === "3/4") return "three quarters";
    return `${a} over ${b}`;
  });
  // powers
  t = t.replace(/\^2\b/g, " squared").replace(/\^3\b/g, " cubed").replace(/\^(-?\w+)/g, (_m, p: string) => ` to the ${p.replace("-", "minus ")}`);
  for (const [re, to] of SIGNS) t = t.replace(re, to);
  t = t.replace(/[πθλΔαβγμρσωφεΩ]/g, (g) => ` ${GREEK[g]} `);
  for (const [re, to] of ABBREVIATIONS) t = t.replace(re, to);
  return t;
}

/** Acronyms always spelled out, per language. Add a language by adding a table; entries need a reviewer's approval. */
const LEXICON: Record<string, Record<string, string>> = {
  en: {
    DNA: "D N A",
    RNA: "R N A",
    mRNA: "m R N A",
    ATP: "A T P",
    pH: "P H",
    UV: "U V",
    LED: "L E D",
    DC: "D C",
    GPS: "G P S",
    CPU: "C P U",
    USB: "U S B",
    LCD: "L C D",
    AI: "A I",
    PDF: "P D F",
  },
};

/** Applies the pronunciation lexicon for the language (the part of "en-IN" before the dash). */
export function applyLexicon(text: string, lang: string): string {
  const table = LEXICON[lang.toLowerCase().split("-")[0]];
  if (!table) return text;
  return text.replace(/\b[A-Za-z]{2,5}\b/g, (w) => table[w] ?? w);
}

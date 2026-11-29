import { CONCEPT_WORDS } from "../lexicon/quantities";
import { ASK_TRIGGERS, AVERAGE_WORDS, END_REST_PHRASES, START_REST_PHRASES } from "../lexicon/questions";
import { DIMS, dimEq, unitText, type DimKey } from "../parse/dims";
import { fmt } from "../parse/format";
import { readQuantities, type Reading } from "../parse/quantities";
import type { UnitAlt } from "../parse/units";
import { FORMULAS } from "./table";
import type { Formula, Var } from "./types";

/**
 * Chooses the formula for a typed problem. Dimensions decide which formulas can fit; names and symbols decide which
 * number is which; the "find ..." phrase decides what is asked. When two formulas fit equally the caller gets both
 * (ambiguity) and must ask. Nothing is guessed.
 */
export interface Given {
  sym: string;
  value: number; // SI
  shown: string;
  how: "symbol" | "name" | "dim" | "order" | "implied" | "default";
  reading?: Reading;
  alt?: UnitAlt;
}

export interface Candidate {
  formula: Formula;
  givens: Given[];
  unknown: Var;
  missing: Var[];
  confidence: number;
  asked: boolean;
  notes: string[];
  assignTie: boolean; // two ways of assigning the numbers scored the same
}

export const MAX_READINGS = 12;
const WORD = /[\p{L}\p{M}\p{N}']+/gu;

export function wordsOf(s: string): string[] {
  return s.toLowerCase().match(WORD) ?? [];
}

function hasPhrase(words: string[], phrase: string[]): boolean {
  if (phrase.length === 0 || phrase.length > words.length) return false;
  for (let i = 0; i + phrase.length <= words.length; i++) {
    let ok = true;
    for (let j = 0; j < phrase.length; j++) {
      if (words[i + j] !== phrase[j]) {
        ok = false;
        break;
      }
    }
    if (ok) return true;
  }
  return false;
}

const NAME_CACHE = new Map<string, string[][]>();
function namesOf(concept: string): string[][] {
  let n = NAME_CACHE.get(concept);
  if (!n) {
    n = (CONCEPT_WORDS[concept] ?? []).map((p) => wordsOf(p));
    NAME_CACHE.set(concept, n);
  }
  return n;
}

/** Length in words of the longest name of this concept found in the words (0 when none). */
export function nameLen(words: string[], concept: string): number {
  let best = 0;
  for (const p of namesOf(concept)) if (p.length > best && hasPhrase(words, p)) best = p.length;
  return best;
}

// ---- what is asked ------------------------------------------------------------------------------------------

export interface Asked {
  concepts: Set<string>;
  symbols: Set<string>;
  any: boolean;
}

const QUANTITY_TRIGGERS = new Set([
  "how far", "how long", "how fast", "how high", "how tall", "how deep", "how heavy", "how hot", "how cold",
  "what percent", "what percentage", "how much percent",
]);
const BOUND = "(?<![\\p{L}\\p{M}\\p{N}])";
const BOUND_END = "(?![\\p{L}\\p{M}\\p{N}])";
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TRIGGER_RE = new RegExp(
  `${BOUND}(?:${[...ASK_TRIGGERS].sort((a, b) => b.length - a.length).map(esc).join("|")})${BOUND_END}`,
  "giu",
);
/** Verbs that come after what they ask for ("speed batao"): the target is the words before them. */
const POSTPOSED = new Set(["batao", "bataiye", "nikalo", "nikalein", "nikaalo", "gyat karo", "gyaat karo", "निकालो", "बताओ", "ज्ञात कीजिए"]);
const SYMBOL_OK_NEXT = new Set(["", "if", "when", "given", "where", "for", "in", "at", "using", "with", "from", "and"]);
const SKIP_BEFORE_SYMBOL = new Set(["the", "value", "of", "for"]);

let knownSymbols: Set<string> | null = null;
function allSymbols(): Set<string> {
  if (!knownSymbols) {
    knownSymbols = new Set();
    for (const f of FORMULAS) for (const v of f.vars) [v.sym, ...(v.aliases ?? [])].forEach((s) => knownSymbols!.add(s));
  }
  return knownSymbols;
}

export function readAsked(text: string): Asked {
  const concepts = new Set<string>();
  const symbols = new Set<string>();
  TRIGGER_RE.lastIndex = 0;
  for (const m of text.matchAll(TRIGGER_RE)) {
    const trig = m[0].toLowerCase();
    const after = text.slice((m.index ?? 0) + m[0].length).split(/[.?!;\n]/)[0];
    const raw = after.match(WORD) ?? [];
    const stop = raw.findIndex((t) => /\d/.test(t));
    const toks = (stop >= 0 ? raw.slice(0, stop) : raw).slice(0, 5);
    let before: string[] = [];
    if (POSTPOSED.has(trig)) {
      const prior = wordsOf(text.slice(0, m.index ?? 0).split(/[.?!;\n]/).pop() ?? "");
      for (let i = prior.length - 1; i >= 0 && before.length < 4 && !/\d/.test(prior[i]); i--) before.unshift(prior[i]);
    }
    const target = [...before, ...(QUANTITY_TRIGGERS.has(trig) ? wordsOf(trig) : []), ...toks.map((t) => t.toLowerCase())];
    let max = 0;
    const per: [string, number][] = [];
    for (const c of Object.keys(CONCEPT_WORDS)) {
      const l = nameLen(target, c);
      if (l > 0) per.push([c, l]);
      if (l > max) max = l;
    }
    for (const [c, l] of per) if (l === max) concepts.add(c);
    // "find F", "find the value of R if ..."
    let i = 0;
    while (i < toks.length && SKIP_BEFORE_SYMBOL.has(toks[i].toLowerCase())) i++;
    const cand = toks[i];
    if (cand && (/^[A-Za-z]$/.test(cand) || allSymbols().has(cand)) && SYMBOL_OK_NEXT.has((toks[i + 1] ?? "").toLowerCase())) {
      symbols.add(cand);
    }
  }
  for (const m of text.matchAll(/(?<![A-Za-z0-9])([A-Za-z][A-Za-z0-9]{0,5})\s*=\s*\?/g)) symbols.add(m[1]);
  return { concepts, symbols, any: concepts.size > 0 || symbols.size > 0 };
}

function qualifies(v: Var, a: Asked): boolean {
  return a.concepts.has(v.concept) || a.symbols.has(v.sym) || (v.aliases ?? []).some((s) => a.symbols.has(s));
}

// ---- assigning numbers to variables ---------------------------------------------------------------------------

interface Fit {
  score: number;
  value: number;
  alt?: UnitAlt;
  how: "symbol" | "name" | "dim";
}

function symbolMatches(v: Var, symbol: string): boolean {
  return v.sym === symbol || (v.aliases ?? []).includes(symbol);
}

function signOk(v: Var, x: number): boolean {
  if (!Number.isFinite(x)) return false;
  if (v.sign === "pos") return x > 0;
  if (v.sign === "nonneg") return x >= 0;
  return true;
}

function fit(f: Formula, v: Var, r: Reading): Fit | null {
  const symMatch = r.symbol !== undefined && symbolMatches(v, r.symbol);
  if (r.symbol !== undefined && !symMatch && f.vars.some((w) => symbolMatches(w, r.symbol as string))) return null;
  const nm = nameLen(r.before, v.concept) + 0.4 * nameLen(r.after, v.concept);
  const evidence = (symMatch ? 3 : 0) + nm;
  const how: Fit["how"] = symMatch ? "symbol" : nm > 0 ? "name" : "dim";
  const vdim = DIMS[v.dim];
  if (r.plain) {
    if (v.pct) {
      if (!(symMatch || nm > 0 || r.after.some((w) => w === "percent" || w === "pct" || w === "per"))) return null;
      const x = r.raw / 100;
      return signOk(v, x) ? { score: 0.8 + evidence, value: x, how } : null;
    }
    if (v.dim === "none") {
      const x = r.raw;
      return signOk(v, x) ? { score: 0.3 + evidence, value: x, how } : null;
    }
    if (evidence <= 0) return null;
    return signOk(v, r.raw) ? { score: 0.5 + evidence, value: r.raw, how } : null;
  }
  for (const alt of r.alts) {
    let x: number | null = null;
    if (v.pct) {
      if (alt.percent) x = r.raw * alt.factor;
    } else if (alt.percent) {
      x = null;
    } else if (dimEq(alt.dim, vdim)) {
      x = v.delta ? r.raw * alt.factor : r.raw * alt.factor + alt.offset;
    } else if (v.asCount !== undefined && dimEq(alt.dim, DIMS.time)) {
      x = r.raw * alt.factor * v.asCount;
    }
    if (x !== null && signOk(v, x)) return { score: 1 + evidence, value: x, alt, how };
  }
  return null;
}

interface Slot {
  v: Var;
  r: Reading;
  fit: Fit;
}

function describe(r: Reading, x: number, unit: string, how: string): string | null {
  if (r.plain) return how === "dim" ? null : `${r.shown} read as ${fmt(x)} ${unit}`.trim();
  const a = r.alts[0];
  if (a && (a.factor !== 1 || a.offset !== 0)) return `${r.shown} = ${fmt(x)} ${unit}`.trim();
  return null;
}

interface Flags {
  startRest: boolean;
  endRest: boolean;
}

function tryAssign(f: Formula, u: Var, readings: Reading[], asked: Asked, flags: Flags, lowerText: string, rawLower: string): Candidate | null {
  const others = f.vars.filter((v) => v !== u);
  const implied: Given[] = [];
  const free: Var[] = [];
  for (const v of others) {
    if ((v.zeroWhen === "start" && flags.startRest) || (v.zeroWhen === "end" && flags.endRest)) {
      implied.push({ sym: v.sym, value: 0, shown: `${v.sym} = 0`, how: "implied" });
    } else free.push(v);
  }
  const required = free.filter((v) => v.default === undefined);

  let best: { slots: Slot[]; score: number; skipped: number } | null = null;
  let bestCount = 0;
  const chosen: Slot[] = [];
  const skippedUnits: Reading[] = [];

  const finish = (skipped: number, base: number) => {
    const missing = required.filter((v) => !chosen.some((s) => s.v === v)).length;
    if (asked.any ? missing > 2 : missing > 0) return;
    if (chosen.length + implied.length === 0) return;
    // A number that was typed but could not be used (zero time, negative mass, overflow) must not be silently dropped.
    if (skippedUnits.length > 0 && missing > 0) return;
    const lost = required.filter((v) => !chosen.some((s) => s.v === v));
    if (skippedUnits.some((r) => lost.some((v) => r.alts.some((a) => dimEq(a.dim, DIMS[v.dim]))))) return;
    let score = base - 0.6 * missing;
    for (let i = 0; i < chosen.length; i++) {
      for (let j = i + 1; j < chosen.length; j++) {
        const a = chosen[i];
        const b = chosen[j];
        if (a.v.dim !== b.v.dim || a.v.rank === undefined || b.v.rank === undefined) continue;
        const inOrder = a.r.start < b.r.start ? a.v.rank < b.v.rank : a.v.rank > b.v.rank;
        score += inOrder ? 0.3 : -0.3;
      }
    }
    if (!best || score > best.score + 1e-9) {
      best = { slots: [...chosen], score, skipped };
      bestCount = 1;
    } else if (Math.abs(score - best.score) <= 1e-9) {
      const same = best.slots.length === chosen.length && best.slots.every((s) => chosen.some((c) => c.v === s.v && c.r === s.r));
      if (!same) bestCount++;
    }
  };

  const rec = (i: number, used: Set<Var>, base: number, skipped: number) => {
    if (i === readings.length) {
      finish(skipped, base);
      return;
    }
    const r = readings[i];
    for (const v of free) {
      if (used.has(v)) continue;
      const ft = fit(f, v, r);
      if (!ft) continue;
      used.add(v);
      chosen.push({ v, r, fit: ft });
      rec(i + 1, used, base + ft.score, skipped);
      chosen.pop();
      used.delete(v);
    }
    if (r.plain) rec(i + 1, used, base - 0.05, skipped);
    else if (skipped < 1) {
      skippedUnits.push(r);
      rec(i + 1, used, base - 1.5, skipped + 1);
      skippedUnits.pop();
    }
  };
  rec(0, new Set(), 0, 0);
  if (!best) return null;
  const pick = best as { slots: Slot[]; score: number; skipped: number };

  const givens: Given[] = [...implied];
  const notes: string[] = [];
  for (const s of pick.slots) {
    givens.push({ sym: s.v.sym, value: s.fit.value, shown: s.r.shown, how: s.fit.how, reading: s.r, alt: s.fit.alt });
    const d = describe(s.r, s.fit.value, unitText(DIMS[s.v.dim]), s.fit.how);
    if (d) notes.push(d);
  }
  for (const v of free) {
    if (v.default !== undefined && !pick.slots.some((s) => s.v === v)) {
      givens.push({ sym: v.sym, value: v.default, shown: `${v.sym} = ${fmt(v.default)}`, how: "default" });
      notes.push(`${v.sym} = ${fmt(v.default)} ${unitText(DIMS[v.dim])} (assumed)`.trim());
    }
  }
  for (const g of implied) notes.push(`${g.sym} = 0`);
  const missing = required.filter((v) => !pick.slots.some((s) => s.v === v));

  // A formula made of plain numbers needs a word that says what kind of problem it is.
  const assignedUnits = pick.slots.some((s) => !s.r.plain && s.r.alts.some((a) => a.percent || dimEq(a.dim, DIMS.money)));
  if (f.cues && !assignedUnits && !f.cues.some((c) => (c === "%" ? rawLower.includes("%") : ` ${lowerText} `.includes(` ${c} `)))) return null;
  // Without any unit, symbol or name evidence a plain number is not enough to pick a formula.
  if (pick.slots.length > 0 && pick.slots.every((s) => s.r.plain && s.fit.how === "dim") && !f.cues) return null;

  const strong = pick.slots.length > 0 && pick.slots.every((s) => s.fit.how !== "dim");
  const askedOk = asked.any && qualifies(u, asked);
  let confidence = 0.55 + (askedOk ? 0.2 : 0) + (strong ? 0.1 : 0) - 0.12 * missing.length - 0.15 * pick.skipped;
  if (bestCount > 1) confidence -= 0.25;
  if (pick.slots.length + implied.length < 1) confidence -= 0.2;
  confidence = Math.max(0.2, Math.min(0.92, confidence));
  const order = (g: Given) => f.vars.findIndex((v) => v.sym === g.sym);
  givens.sort((a, b) => order(a) - order(b));
  return { formula: f, givens, unknown: u, missing, confidence, asked: askedOk, notes, assignTie: bestCount > 1 };
}

// ---- the average of a list --------------------------------------------------------------------------------------

export const MEAN_ID = "mean";

export function meanFormula(n: number, dim: DimKey): Formula {
  const syms = Array.from({ length: n }, (_, i) => `x${i + 1}`);
  const vars: Var[] = [{ sym: "mean", concept: "mean", dim }, ...syms.map((s): Var => ({ sym: s, concept: "mean", dim }))];
  return {
    id: MEAN_ID,
    eq: `mean = (${syms.join(" + ")}) / ${n}`,
    vars,
    solve: { mean: [`(${syms.join(" + ")}) / ${n}`, (x) => syms.reduce((a, s) => a + x[s], 0) / n] },
    terms: [{ mean: 1 }, ...syms.map((s) => ({ [s]: 1 }))],
    forward: "mean",
  };
}

function dimKeyOf(alt: UnitAlt | undefined): DimKey | null {
  if (!alt) return "none";
  for (const k of Object.keys(DIMS) as DimKey[]) if (dimEq(DIMS[k], alt.dim)) return k;
  return null;
}

function tryMean(readings: Reading[], words: string[]): Candidate | null {
  if (!AVERAGE_WORDS.some((w) => hasPhrase(words, wordsOf(w)))) return null;
  const list = readings.filter((r) => r.symbol === undefined || r.plain);
  if (list.length < 2 || list.length > 10) return null;
  const alt = list.find((r) => !r.plain)?.alts[0];
  const key = dimKeyOf(alt);
  if (!key) return null;
  const vals: number[] = [];
  for (const r of list) {
    if (r.plain && alt) return null;
    if (!r.plain && !r.alts.some((a) => dimEq(a.dim, DIMS[key]))) return null;
    const a = r.alts.find((x) => dimEq(x.dim, DIMS[key]));
    vals.push(a ? r.raw * a.factor + a.offset : r.raw);
  }
  const f = meanFormula(list.length, key);
  const givens: Given[] = list.map((r, i) => ({ sym: `x${i + 1}`, value: vals[i], shown: r.shown, how: "name", reading: r, alt: r.alts[0] }));
  return { formula: f, givens, unknown: f.vars[0], missing: [], confidence: 0.85, asked: true, notes: [], assignTie: false };
}

// ---- entry point --------------------------------------------------------------------------------------------------

export interface MatchResult {
  candidates: Candidate[]; // best first, one per formula
  readings: Reading[];
}

export function findCandidates(text: string): MatchResult {
  const readings = readQuantities(text).slice(0, MAX_READINGS);
  const words = wordsOf(text);
  const asked = readAsked(text);
  const lower = words.join(" ");
  const flags: Flags = {
    startRest: START_REST_PHRASES.some((p) => hasPhrase(words, wordsOf(p))),
    endRest: END_REST_PHRASES.some((p) => hasPhrase(words, wordsOf(p))),
  };
  const out: Candidate[] = [];
  const mean = tryMean(readings, words);
  if (mean) out.push(mean);
  if (readings.length > 0) {
    for (const f of FORMULAS) {
      let best: Candidate | null = null;
      for (const u of f.vars) {
        if (u.default !== undefined) continue;
        if ((u.zeroWhen === "start" && flags.startRest) || (u.zeroWhen === "end" && flags.endRest)) continue;
        if (asked.any && !qualifies(u, asked)) continue;
        const c = tryAssign(f, u, readings, asked, flags, lower, text.toLowerCase());
        if (c && (!best || c.confidence > best.confidence)) best = c;
      }
      if (best) out.push(best);
    }
  }
  out.sort((a, b) => b.confidence - a.confidence);
  return { candidates: out, readings };
}

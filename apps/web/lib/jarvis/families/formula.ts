import { say } from "../copy";
import { formulaAlternates } from "../formula/alternates";
import { diagnoseNumber } from "../formula/diagnose";
import { planExplore } from "../formula/explore";
import { findCandidates, meanFormula, type Candidate } from "../formula/match";
import { buildSolution, computeUnknown, displayFor, prettyUnit, substituteText, varOf, type Display } from "../formula/solve";
import { formulaById } from "../formula/table";
import type { Formula, Vals } from "../formula/types";
import { DIMS, unitText, type DimKey } from "../parse/dims";
import { fmt } from "../parse/format";
import { MAX_TEXT } from "../parse/quantities";
import type {
  BeatChip,
  Diagnosis,
  Family,
  FigureSpec,
  Lesson,
  LessonStep,
  Missing,
  ParsedProblem,
  Quantity,
  RevealBeat,
  Say,
} from "../types";

/** Family "formula": one relation from the table, chosen by the dimensions of the numbers and the thing asked for. */

const SKILL = "JV.GEN.FORMULA_USE";
const MIN_CONFIDENCE = 0.4;

function formulaOf(p: ParsedProblem): Formula {
  const id = String(p.extra?.formula ?? "");
  if (id === "mean") return meanFormula(Number(p.extra?.n ?? 2), String(p.extra?.meanDim ?? "none") as DimKey);
  const f = formulaById(id);
  if (!f) throw new Error(`unknown formula ${id}`);
  return f;
}

function valsOf(p: ParsedProblem): Vals {
  const v: Vals = {};
  for (const g of p.givens) v[g.symbol] = g.value;
  return v;
}

/** The unit the student is asked in: the unit they typed for the same kind of quantity, else the SI unit. */
function preferred(c: Candidate, dim: DimKey): Display | undefined {
  for (const g of c.givens) {
    const a = g.alt;
    const r = g.reading;
    if (!a || !r || a.offset !== 0 || a.factor === 1 || a.percent) continue;
    if (a.dim.every((e, i) => e === DIMS[dim][i]) && r.unitText) return { unit: r.unitText, scale: a.factor };
  }
  return undefined;
}

function toProblem(c: Candidate, tie: string[]): ParsedProblem {
  const f = c.formula;
  const givens: Quantity[] = c.givens.map((g) => {
    const v = varOf(f, g.sym);
    return { symbol: g.sym, value: g.value, unit: unitText(DIMS[v.dim]), shown: g.how === "default" || g.how === "implied" ? g.shown : g.shown };
  });
  const extra: Record<string, string | number> = { formula: f.id, asked: c.asked ? 1 : 0 };
  if (f.id === "mean") {
    extra.n = f.vars.length - 1;
    extra.meanDim = f.vars[0].dim;
  }
  for (const g of c.givens) {
    if (g.reading && g.alt && (g.alt.factor !== 1 || g.alt.offset !== 0)) extra[`raw_${g.sym}`] = g.reading.raw;
  }
  const disp = displayFor(c.unknown, preferred(c, c.unknown.dim));
  extra.showUnit = disp.unit;
  extra.showScale = disp.scale;
  if (tie.length > 1) extra.tie = tie.join(",");
  const missing: Missing[] = c.missing.map((v) => {
    const d = displayFor(v, preferred(c, v.dim));
    return { key: v.sym, label: say(d.unit ? `core.ask.${v.concept}` : `core.ask_plain.${v.concept}`, { unit: d.unit }), unit: unitText(DIMS[v.dim]), displayUnit: d.unit, scale: d.scale };
  });
  return {
    family: "formula",
    topic: f.id,
    givens,
    unknown: c.unknown.sym,
    missing,
    notes: c.notes,
    confidence: c.confidence,
    extra,
  };
}

function feasible(c: Candidate): boolean {
  if (c.missing.length > 0) return true;
  const vals: Vals = {};
  for (const g of c.givens) vals[g.sym] = g.value;
  const x = computeUnknown(c.formula, c.unknown.sym, vals);
  return Number.isFinite(x);
}

/** All readings of the text, best first (one per formula). */
export function formulaCandidates(text: string): { problem: ParsedProblem; tie: string[] }[] {
  if (text.length === 0 || text.length > MAX_TEXT) return [];
  const { candidates } = findCandidates(text);
  const ok = candidates.filter((c) => c.confidence >= MIN_CONFIDENCE && feasible(c));
  if (ok.length === 0) return [];
  const top = ok[0].confidence;
  const tie = ok.filter((c) => top - c.confidence <= 0.1 && c.missing.length === ok[0].missing.length).map((c) => c.formula.id);
  return ok.map((c) => ({ problem: toProblem(c, tie.includes(c.formula.id) ? tie : []), tie: tie.includes(c.formula.id) ? tie : [] }));
}

/** A reading forced to one formula (the student tapped a choice). */
export function matchFormulaId(text: string, id: string): ParsedProblem | null {
  const all = formulaCandidates(text);
  const hit = all.find((x) => x.problem.topic === id);
  if (!hit) return null;
  const p = { ...hit.problem, extra: { ...hit.problem.extra } };
  delete p.extra.tie;
  return p;
}

function listGivens(p: ParsedProblem): string {
  return p.givens.map((g) => `${g.symbol} = ${fmt(g.value)} ${prettyUnit(g.unit)}`.trim()).join("; ");
}

function displayOf(p: ParsedProblem): Display {
  return { unit: String(p.extra?.showUnit ?? ""), scale: Number(p.extra?.showScale ?? 1) || 1 };
}

function conversions(p: ParsedProblem): string[] {
  const out: string[] = [];
  for (const g of p.givens) {
    if (p.extra?.[`raw_${g.symbol}`] !== undefined) out.push(`${g.shown} = ${fmt(g.value)} ${prettyUnit(g.unit)}`.trim());
  }
  return out;
}

function lessonFor(p: ParsedProblem): Lesson {
  if (p.missing.length > 0) throw new Error("problem is not complete");
  const f = formulaOf(p);
  const unknown = p.unknown ?? f.vars[0].sym;
  const vals = valsOf(p);
  const value = computeUnknown(f, unknown, vals);
  if (!Number.isFinite(value)) throw new Error("no finite answer");
  const u = varOf(f, unknown);
  const disp = { ...displayFor(u, displayOf(p)) };
  const solution = buildSolution(f, unknown, vals, disp);
  const shown = solution.answers[0].shown;
  const full: Vals = { ...vals, [unknown]: value };
  const conv = conversions(p);

  const beats: RevealBeat[] = [
    {
      say: say("core.beat.formula", { eq: f.eq, unknown }),
      cues: ["inputs"],
      chips: [{ say: say("core.chip.rule", { text: f.eq }), rule: true }],
    },
  ];
  if (conv.length) {
    beats.push({
      say: say("core.beat.convert", { text: conv.join("; ") }),
      cues: [],
      chips: conv.map((t): BeatChip => ({ say: say("core.chip.text", { text: t }) })),
    });
  }
  beats.push({
    say: say("core.beat.substitute", { text: `${unknown} = ${substituteText(f, unknown, vals)}` }),
    cues: [],
    chips: [{ say: say("core.chip.text", { text: listGivens(p) }) }],
  });
  beats.push({
    say: say("core.beat.compute", { text: `${unknown} = ${fmt(value)} ${prettyUnit(u.show ? "" : unitText(DIMS[u.dim]))}`.trim(), answer: shown }),
    cues: ["output", "readouts"],
    chips: [{ say: say("core.chip.answer", { text: `${unknown} = ${shown}` }) }],
  });
  beats.push({
    say: say("core.beat.check", { text: f.eq }),
    cues: ["check"],
    chips: solution.checks.filter((c) => c.ok).map((c): BeatChip => ({ say: say(`core.check.${c.id}`) })),
  });

  const steps: LessonStep[] = [
    {
      kind: "attempt",
      id: "attempt",
      prompt: say(disp.unit ? `core.attempt.${u.concept}` : `core.attempt_plain.${u.concept}`, { unit: disp.unit, sym: unknown }),
      unit: unitText(DIMS[u.dim]),
      displayUnit: disp.unit,
      scale: disp.scale,
      skill: SKILL,
      // The help ladder: what is given and asked, then the rule, then the numbers in place. Never the answer.
      hints: [
        say("core.hint.attempt.given", { givens: listGivens(p), unknown }),
        say("core.hint.attempt.formula", { eq: f.eq }),
        say("core.hint.attempt.sub", { text: `${unknown} = ${substituteText(f, unknown, vals)}` }),
      ],
    },
    { kind: "reveal", id: "reveal", beats },
  ];
  let figure: FigureSpec | undefined;
  const skills = [SKILL];
  const plan = f.id === "mean" ? null : planExplore(f, unknown, vals);
  if (plan) {
    const ps = { drag: plan.drag, out: unknown };
    figure = {
      id: "relation",
      params: full,
      data: { formula: f.id, out: unknown, drag: plan.drag },
      drag: { param: plan.drag, min: plan.min, max: plan.max, step: plan.step, label: say("core.fig.drag", { sym: plan.drag }) },
    };
    steps.push({
      kind: "explore",
      id: "explore",
      goal: {
        id: "explore",
        ask: say(plan.predicate === "outputDoubled" ? "core.explore.double" : "core.explore.half", ps),
        hints: [say("core.explore.hint1", ps), say("core.explore.hint2", ps), say("core.explore.hint3", ps)],
        win: say("core.explore.win", ps),
        predicate: plan.predicate,
        band: { from: Math.min(plan.target * 0.97, plan.target * 1.03), to: Math.max(plan.target * 0.97, plan.target * 1.03) },
        skill: "JV.GEN.EXPLORE_RELATION",
      },
    });
    skills.push("JV.GEN.EXPLORE_RELATION");
  }
  steps.push({
    kind: "recap",
    id: "recap",
    say: say("core.recap.formula", { eq: f.eq, text: `${unknown} = ${shown}` }),
    chips: [
      { say: say("core.chip.rule", { text: f.eq }), rule: true },
      { say: say("core.chip.answer", { text: `${unknown} = ${shown}` }) },
    ],
  });
  return { id: `jv-formula-${f.id}-${unknown}`, family: "formula", title: say(`formula.${f.id}.title`), problem: p, solution, figure, steps, skills };
}

function diagnoseFor(lesson: Lesson, stepId: string, answer: string | number): Diagnosis {
  if (stepId !== "attempt" || typeof answer !== "number") return { correct: false, skill: SKILL };
  const p = lesson.problem;
  const f = formulaOf(p);
  const unknown = p.unknown ?? f.vars[0].sym;
  const vals = valsOf(p);
  const correct = lesson.solution.answers[0]?.value ?? computeUnknown(f, unknown, vals);
  const raw: Vals = {};
  let any = false;
  for (const g of p.givens) {
    const r = p.extra?.[`raw_${g.symbol}`];
    if (typeof r === "number") {
      raw[g.symbol] = r;
      any = true;
    }
  }
  const alts = formulaAlternates(f, unknown, vals, any ? raw : null, displayOf(p).scale);
  return diagnoseNumber(answer, correct, alts, SKILL);
}

function readBackFor(p: ParsedProblem): Say {
  const f = formulaOf(p);
  const base = { eq: f.eq, givens: listGivens(p), unknown: p.unknown ?? "" };
  return say(p.missing.length ? "core.readback.formula_missing" : "core.readback.formula", {
    ...base,
    need: p.missing.map((m) => m.key).join(", "),
  });
}

function completeFor(p: ParsedProblem, key: string, valueSi: number): ParsedProblem {
  const m = p.missing.find((x) => x.key === key);
  if (!m || !Number.isFinite(valueSi)) return p;
  const f = formulaOf(p);
  const v = f.vars.find((x) => x.sym === key);
  if (!v) return p;
  if ((v.sign === "pos" && !(valueSi > 0)) || (v.sign === "nonneg" && !(valueSi >= 0))) return p;
  const given: Quantity = { symbol: key, value: valueSi, unit: m.unit, shown: `${fmt(valueSi / m.scale)} ${m.displayUnit}`.trim() };
  const order = f.vars.map((x) => x.sym);
  const givens = [...p.givens, given].sort((a, b) => order.indexOf(a.symbol) - order.indexOf(b.symbol));
  const extra = { ...p.extra };
  if (m.scale !== 1) extra[`raw_${key}`] = valueSi / m.scale;
  const out: ParsedProblem = {
    ...p,
    givens,
    missing: p.missing.filter((x) => x.key !== key),
    notes: [...p.notes, `${given.shown} = ${fmt(valueSi)} ${prettyUnit(m.unit)}`.trim()],
    extra,
  };
  delete out.extra?.tie;
  return out;
}

export const formulaFamily: Family = {
  id: "formula",
  match(text: string): ParsedProblem | null {
    const all = formulaCandidates(text);
    return all.length ? all[0].problem : null;
  },
  complete: completeFor,
  readBack: readBackFor,
  lesson: lessonFor,
  diagnose: diagnoseFor,
};

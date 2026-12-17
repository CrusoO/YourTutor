import { detectMath } from "../../doubt/detect";
import { Frac } from "../../doubt/frac";
import { solve } from "../../doubt/solve";
import { describeAnswer, renderMove, renderStep } from "../../doubt/steps";
import { qApprox, qToString } from "../../doubt/surd";
import type { MathCandidate, Solution as MathSolution } from "../../doubt/types";
import { say } from "../copy";
import { diagnoseNumber, type Alternate } from "../formula/diagnose";
import type { Answer, BeatChip, CheckResult, Diagnosis, Family, Lesson, LessonStep, ParsedProblem, RevealBeat, Say } from "../types";

/**
 * Family "equation": linear and polynomial equations, pairs of linear equations, and plain arithmetic. It wraps the
 * exact solver in lib/doubt (detectMath, solve, steps) and adds the lesson shape and the diagnosis of wrong attempts.
 * The solver's step wording is that module's own English copy; the sentences around it come from the core copy table.
 */
const MAX_LEN = 400;

type Kind = "linear_equation" | "quadratic_equation" | "polynomial_equation" | "linear_system" | "arithmetic";

function num(f: Frac): number {
  return Number(f.n) / Number(f.d);
}

function coeffs(list: string[] | undefined): number[] {
  return (list ?? []).map((s) => {
    const f = Frac.parse(s);
    return f ? num(f) : NaN;
  });
}

function degreeOf(c: MathCandidate): number {
  const l = coeffs(c.lhs);
  const r = coeffs(c.rhs);
  let d = 0;
  for (let i = 0; i < Math.max(l.length, r.length); i++) if ((l[i] ?? 0) - (r[i] ?? 0) !== 0) d = i;
  return d;
}

function kindOf(c: MathCandidate): Kind {
  if (c.kind === "linear_system") return "linear_system";
  if (c.kind === "arith") return "arithmetic";
  const d = degreeOf(c);
  return d <= 1 ? "linear_equation" : d === 2 ? "quadratic_equation" : "polynomial_equation";
}

function candidateOf(p: ParsedProblem): MathCandidate {
  return JSON.parse(String(p.extra?.json)) as MathCandidate;
}

function roots(c: MathCandidate, sol: MathSolution): number[] {
  return sol.exact.map((q) => num(qApprox(q)));
}

function answerLetters(c: MathCandidate): string[] {
  if (c.kind === "linear_system") return [c.variable[0] ?? "x", c.variable[1] ?? "y"];
  if (c.kind === "arith") return ["result"];
  return [c.variable || "x"];
}

function matchEquation(text: string): ParsedProblem | null {
  if (text.length === 0 || text.length > MAX_LEN) return null;
  const d = detectMath(text);
  if (d.kind !== "candidate") return null;
  const c = d.candidate;
  if (c.kind === "poly_simplify") return null;
  const sol = solve(c);
  if (sol.status !== "solved") return null;
  const kind = kindOf(c);
  const letters = answerLetters(c);
  return {
    family: "equation",
    topic: kind,
    givens: [],
    unknown: kind === "arithmetic" ? undefined : letters[0],
    missing: [],
    notes: [c.display],
    confidence: kind === "arithmetic" ? 0.55 : kind === "linear_system" ? 0.85 : 0.9,
    extra: { kind, display: c.display, json: JSON.stringify(c), variable: c.variable },
  };
}

function lessonFor(p: ParsedProblem): Lesson {
  const c = candidateOf(p);
  const sol = solve(c);
  if (sol.status !== "solved") throw new Error("equation has no single answer set");
  const kind = String(p.extra?.kind) as Kind;
  const letters = answerLetters(c);
  const values = roots(c, sol);
  const answers: Answer[] = sol.exact.map((q, i) => {
    const letter = c.kind === "poly_eq" ? letters[0] : (letters[i] ?? letters[0]);
    return { symbol: letter, value: values[i], unit: "", shown: `${letter} = ${qToString(q)}` };
  });
  const text = describeAnswer(sol, c.kind === "linear_system" ? c.variable : c.kind === "arith" ? "" : c.variable);
  const shownAll = c.kind === "arith" ? text : text.replace(/ or /g, ", ");
  if (answers.length === 0) throw new Error("no answers");

  const checks: CheckResult[] = [
    { id: "substitute_back", ok: sol.checked.ok, detail: "Every answer was put back into the original equation and both sides matched exactly." },
    { id: "exact", ok: true, detail: "Worked in exact fractions, so nothing was rounded." },
  ];
  const mathSteps = sol.steps.map((s) => ({ say: say("equation.step", { text: renderStep(s) }), math: s.after || undefined }));

  const beats: RevealBeat[] = sol.steps.map((s, i): RevealBeat => {
    const chips: BeatChip[] = s.after ? [{ say: say("core.chip.text", { text: s.after }), rule: i === sol.steps.length - 1 }] : [];
    return { say: say("equation.step", { text: renderStep(s) }), cues: [], chips };
  });
  beats.push({ say: say("equation.beat.answer", { text: shownAll }), cues: [], chips: [{ say: say("core.chip.answer", { text: shownAll }) }] });

  // The help ladder: a nudge for this kind of problem, then the next move (the move only, not its result), then where one more move leads.
  // A rung is left out when it would contain an answer: for some equations the solver's own early states already are the answer.
  const leaks = (t: string) => answers.some((a) => t.includes(a.shown));
  const hints: Say[] = [say(`equation.hint.nudge.${kind}`)];
  const first = sol.steps[0];
  if (sol.steps.length >= 2 && first && !leaks(first.after ?? "")) hints.push(say("equation.hint.first", { text: renderMove(first) }));
  const nearBy = sol.steps.length >= 3 ? sol.steps[sol.steps.length - 2].after : "";
  if (nearBy && !leaks(nearBy)) hints.push(say("equation.hint.near", { text: nearBy }));

  const skill = kind === "arithmetic" ? "JV.GEN.ARITHMETIC" : kind === "linear_system" ? "JV.GEN.EQ_CHECK" : "JV.GEN.EQ_BALANCE";
  const steps: LessonStep[] = [
    { kind: "attempt", id: "attempt", prompt: say(`equation.attempt.${kind}`, { text: c.display, unknown: letters[0] }), unit: "", displayUnit: "", scale: 1, skill, hints },
    { kind: "reveal", id: "reveal", beats },
    {
      kind: "recap",
      id: "recap",
      say: say("equation.recap", { text: shownAll }),
      chips: [{ say: say("core.chip.answer", { text: shownAll }), rule: true }],
    },
  ];
  return {
    id: `jv-equation-${kind}`,
    family: "equation",
    title: say(`equation.title.${kind}`),
    problem: p,
    solution: { answers, steps: mathSteps, checks, verified: sol.status === "solved" && sol.checked.ok },
    steps,
    skills: [skill],
  };
}

function alternatesFor(c: MathCandidate, sol: MathSolution, values: number[]): Alternate[] {
  const out: Alternate[] = [];
  const push = (id: string, value: number) => {
    if (Number.isFinite(value)) out.push({ id, value });
  };
  if (c.kind === "linear_system") {
    push("JV.GEN.SWAPPED_UNKNOWN", values[1]);
    push("JV.GEN.SIGN_ERROR", -values[0]);
    return out;
  }
  for (const v of values) push("JV.GEN.SIGN_ERROR", -v);
  if (c.kind === "arith") return out;
  const l = coeffs(c.lhs);
  const r = coeffs(c.rhs);
  if (degreeOf(c) === 1) {
    const a = (l[1] ?? 0) - (r[1] ?? 0);
    const b = (l[0] ?? 0) - (r[0] ?? 0);
    const root = values[0];
    push("JV.GEN.NO_DIVIDE", -b);
    push("JV.GEN.EQ_WRONG_INVERSE", -b * a);
    push("JV.GEN.EQ_WRONG_INVERSE", ((r[0] ?? 0) + (l[0] ?? 0)) / a);
    push("JV.GEN.EQ_WRONG_INVERSE", (-b - 2 * (l[0] ?? 0)) / a);
    push("JV.GEN.INVERTED", 1 / root);
  }
  return out;
}

function diagnoseFor(lesson: Lesson, stepId: string, answer: string | number): Diagnosis {
  const skill = lesson.skills[0] ?? "JV.GEN.EQ_BALANCE";
  if (stepId !== "attempt" || typeof answer !== "number" || !Number.isFinite(answer)) return { correct: false, skill };
  const c = candidateOf(lesson.problem);
  const sol = solve(c);
  const values = roots(c, sol);
  if (values.length === 0) return { correct: false, skill };
  if (c.kind === "linear_system") {
    const d = diagnoseNumber(answer, values[0], alternatesFor(c, sol, values), skill);
    return d;
  }
  const hit = values.find((v) => diagnoseNumber(answer, v, [], skill).correct);
  if (hit !== undefined) {
    const more = values.length > 1;
    return more ? { correct: true, skill, feedback: say("equation.more_roots") } : { correct: true, skill };
  }
  const nearest = values.reduce((best, v) => (Math.abs(v - answer) < Math.abs(best - answer) ? v : best), values[0]);
  return diagnoseNumber(answer, nearest, alternatesFor(c, sol, values), skill);
}

function readBackFor(p: ParsedProblem): Say {
  return say("core.readback.equation", { text: String(p.extra?.display ?? "") });
}

export const equationFamily: Family = {
  id: "equation",
  match: matchEquation,
  complete: (p) => p,
  readBack: readBackFor,
  lesson: lessonFor,
  diagnose: diagnoseFor,
};


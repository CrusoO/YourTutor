import { matchFormulaId } from "./families/formula";
import { BYE_WORDS, GREETING_FILLER, GREETING_WORDS, SMALLTALK_WORDS, THANKS_WORDS } from "./lexicon/greetings";
import { CONCEPT_STARTERS, HELP_PHRASES } from "./lexicon/questions";
import { MAX_TEXT } from "./parse/quantities";
import { say } from "./copy";
import type { Choice, Family, FamilyId, ParsedProblem, Route } from "./types";

/**
 * Decides what to do with a typed message. Pure and on the device: the text is never sent anywhere, never logged, and
 * not kept in the Route (only the parsed problem is). The safety screen is injected by the screen (it uses the same
 * published rule table as the composer); this module makes no network call.
 */
export type ScreenVerdict = "ok" | "distress" | "concern" | "blocked" | "too_long" | "empty";

export interface RouterContext {
  screen(text: string): ScreenVerdict;
  families: Family[];
  /** A choice id the student tapped after an ambiguous first read ("family:lens", "formula:ke"). */
  prefer?: string;
  /** Whether a question belongs to the learner's class; absent when the class word table is not loaded. */
  scope?: (text: string) => { kind: string; chapter?: string };
}

const MIN_CONFIDENCE = 0.4;
const TIE_GAP = 0.1;
const SCREEN_LIMIT = 5000;

function wordsOf(s: string): string[] {
  return s.toLowerCase().match(/[\p{L}\p{M}\p{N}']+/gu) ?? [];
}

function startsWithPhrase(words: string[], phrase: string): boolean {
  const p = wordsOf(phrase);
  if (p.length === 0 || p.length > words.length) return false;
  return p.every((w, i) => words[i] === w);
}

const FILLER = new Set(GREETING_FILLER.map((w) => w.toLowerCase()));

/** "hello there!", "thanks a lot", "good morning brownie". Anything with a digit is never small talk. */
function smallTalk(text: string): "greeting" | "thanks" | "bye" | "smalltalk" | null {
  if (/\d/.test(text)) return null;
  const words = wordsOf(text);
  if (words.length === 0 || words.length > 7) return null;
  const sets: ["greeting" | "thanks" | "bye" | "smalltalk", string[]][] = [
    ["thanks", THANKS_WORDS],
    ["bye", BYE_WORDS],
    ["smalltalk", SMALLTALK_WORDS],
    ["greeting", GREETING_WORDS],
  ];
  for (const [kind, list] of sets) {
    for (const phrase of list) {
      const p = wordsOf(phrase);
      if (!startsWithPhrase(words, phrase)) continue;
      const rest = words.slice(p.length);
      if (rest.every((w) => FILLER.has(w))) return kind;
    }
  }
  return null;
}

function containsPhrase(words: string[], phrase: string): boolean {
  const p = wordsOf(phrase);
  if (p.length === 0 || p.length > words.length) return false;
  for (let i = 0; i + p.length <= words.length; i++) {
    if (p.every((w, j) => words[i + j] === w)) return true;
  }
  return false;
}

/** "i dont get it", "explain simpler", "im stuck": the student is lost and has not said on what. Short, no number. */
function isHelpSeeking(text: string): boolean {
  if (/\d/.test(text)) return false;
  const words = wordsOf(text);
  if (words.length === 0 || words.length > 10) return false;
  return HELP_PHRASES.some((p) => containsPhrase(words, p));
}

function isConceptQuestion(text: string): boolean {
  if (/\d/.test(text)) return false;
  const words = wordsOf(text);
  if (words.length < 2) return false;
  return CONCEPT_STARTERS.some((p) => startsWithPhrase(words, p));
}

const SPECIALISTS = new Set<string>(["mirror", "lens"]);

const unsure = (reason: string, key = "core.route.unsure"): Route => ({ kind: "unsure", reason, say: say(key) });

function solveRoute(p: ParsedProblem, reason: string): Route {
  return { kind: "solve", reason, problem: p };
}

function formulaChoices(ids: string[]): Choice[] {
  return ids.map((id) => ({ id: `formula:${id}`, label: say(`formula.${id}.choice`) }));
}

function familyChoices(ids: FamilyId[]): Choice[] {
  return ids.map((id) => ({ id: `family:${id}`, label: say(`core.choice.family.${id}`) }));
}

function safeMatch(f: Family, text: string): ParsedProblem | null {
  try {
    return f.match(text);
  } catch {
    return null;
  }
}

/** x^2, x² or "x squared" next to an equals sign: a quadratic the equation solver can check once the words around it are left out. */
const QUADRATIC = /(\b[a-z]\s*(\^\s*2|²|\*\*\s*2)|\b[a-z]\s+squared)[^=]*=|=[^=]*[a-z]\s*(\^\s*2|²)/i;

function safeScope(ctx: RouterContext, text: string): string {
  try {
    return ctx.scope?.(text).kind ?? "unknown";
  } catch {
    return "unknown";
  }
}

function screenOf(ctx: RouterContext, text: string): Route | null {
  let verdict: ScreenVerdict;
  try {
    verdict = ctx.screen(text.slice(0, SCREEN_LIMIT));
  } catch {
    return unsure("screen_error", "core.route.try_again");
  }
  if (verdict === "distress") return { kind: "safety", reason: "distress", say: say("core.safety.distress"), helplineShown: true };
  if (verdict === "concern") return { kind: "safety", reason: "concern", say: say("core.safety.concern"), helplineShown: false };
  if (verdict === "blocked") return { kind: "safety", reason: "blocked", say: say("core.safety.blocked") };
  if (verdict === "too_long") return unsure("too_long", "core.route.too_long");
  if (verdict === "empty") return unsure("empty", "core.route.empty");
  return null;
}

export function routeText(text: string, ctx: RouterContext): Route {
  const t = typeof text === "string" ? text.trim() : "";
  if (!t) return unsure("empty", "core.route.empty");
  const screened = screenOf(ctx, t);
  if (screened) return screened;
  if (t.length > MAX_TEXT) return unsure("too_long", "core.route.too_long");

  if (ctx.prefer) {
    const forced = resolveChoice(ctx.prefer, t, { ...ctx, prefer: undefined });
    if (forced.kind === "solve") return forced;
  }

  const talk = smallTalk(t);
  if (talk) return { kind: "greeting", reason: talk, say: say(`core.greeting.${talk}`) };

  const found: { family: Family; problem: ParsedProblem }[] = [];
  for (const family of ctx.families) {
    const problem = safeMatch(family, t);
    if (problem && problem.confidence >= MIN_CONFIDENCE) found.push({ family, problem });
  }
  found.sort((a, b) => b.problem.confidence - a.problem.confidence);
  // A family that read a domain word (mirror, lens) beats the generic formula and equation readers: "a concave mirror with
  // f = 10 cm" is a mirror problem that is missing a number, not a tie with a formula that happens to use f.
  if (found.some((x) => SPECIALISTS.has(x.family.id))) {
    const named = found.filter((x) => SPECIALISTS.has(x.family.id));
    const lead = named[0].problem.confidence;
    const rest = found
      .filter((x) => !SPECIALISTS.has(x.family.id))
      .map((x) => ({ ...x, problem: { ...x.problem, confidence: Math.min(x.problem.confidence, lead - TIE_GAP - 0.01) } }));
    found.splice(0, found.length, ...named, ...rest);
  }

  if (found.length === 0) {
    if (isHelpSeeking(t)) return unsure("help_seeking", "core.route.help");
    if (isConceptQuestion(t)) return { kind: "concept", reason: "concept", say: say("core.concept.handoff") };
    if (QUADRATIC.test(t)) return unsure("equation_alone", "core.route.equation_alone");
    if (safeScope(ctx, t) === "off_syllabus") return unsure("off_syllabus", "core.route.off_syllabus");
    return unsure("no_family");
  }
  const top = found[0];
  const tie = typeof top.problem.extra?.tie === "string" ? String(top.problem.extra.tie).split(",") : [];
  if (tie.length > 1) {
    return { kind: "ambiguous", reason: `tie:${tie.join(",")}`, problem: top.problem, choices: formulaChoices(tie), say: say("core.route.ambiguous") };
  }
  const rival = found.find((x) => x.family.id !== top.family.id && top.problem.confidence - x.problem.confidence <= TIE_GAP);
  if (rival) {
    const ids = [top.family.id, rival.family.id];
    return { kind: "ambiguous", reason: `tie:${ids.join(",")}`, choices: familyChoices(ids), say: say("core.route.ambiguous") };
  }
  return solveRoute(top.problem, `family:${top.family.id}`);
}

/** The student tapped one of the choices from an ambiguous route: read the same text that way. */
export function resolveChoice(choiceId: string, text: string, ctx: RouterContext): Route {
  const t = typeof text === "string" ? text.trim() : "";
  if (!t) return unsure("empty", "core.route.empty");
  const screened = screenOf(ctx, t);
  if (screened) return screened;
  if (t.length > MAX_TEXT) return unsure("too_long", "core.route.too_long");
  const [kind, id] = choiceId.split(":");
  if (kind === "formula") {
    const p = matchFormulaId(t, id);
    return p ? solveRoute(p, `choice:${choiceId}`) : unsure("bad_choice");
  }
  if (kind === "family") {
    const family = ctx.families.find((f) => f.id === id);
    const p = family ? safeMatch(family, t) : null;
    return p ? solveRoute(p, `choice:${choiceId}`) : unsure("bad_choice");
  }
  return unsure("bad_choice");
}

/** Follow-up: the student typed the missing number (as typed, before unit scaling). */
export function completeProblem(problem: ParsedProblem, key: string, rawNumber: number, family: Family): ParsedProblem {
  const m = problem.missing.find((x) => x.key === key);
  if (!m || !Number.isFinite(rawNumber)) return problem;
  return family.complete(problem, key, rawNumber * m.scale);
}

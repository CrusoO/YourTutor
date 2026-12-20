import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { detectMath } from "@/lib/doubt/detect";
import { solve } from "@/lib/doubt/solve";
import { qToString } from "@/lib/doubt/surd";
import { EQ_GAPS, LEVEL_QUESTIONS, READY_PRACTICE } from "@/lib/jarvis/probe/level-eq";
import { SAMPLE_EQUATIONS } from "@/lib/jarvis/signoff/unit";

/**
 * Paper pre and post forms for the adult pilot, built to match the unit: the same four steps and the same five slips as the in-app
 * level check, but with NEW numbers, so a learner who has used the app has not already seen these questions. Two forms of eight
 * (two per step); half the group sits P then Q, half Q then P, so one form being harder cannot look like learning.
 *
 * Each item carries the answer a learner who made each slip would get, so a tutor can mark the mistake, not only right or wrong.
 * The tests below check every answer against the exact solver and that no item repeats anything the app shows.
 * Writes the printable forms only when PILOT_FORMS_OUT names a folder.
 */
type Frac = [number, number];
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
const frac = (n: number, d: number): Frac => {
  const g = gcd(n, d) || 1;
  const s = d < 0 ? -1 : 1;
  return [(s * n) / g, (s * d) / g];
};
const cx = (c: number): string => (c === 1 ? "x" : `${c}x`);
const show = ([n, d]: Frac): string => (d === 1 ? String(n) : `${n}/${d}`);

type Slip = keyof typeof EQ_GAPS;
export interface PaperItem {
  step: 1 | 2 | 3 | 4;
  eq: string;
  right: Frac;
  slips: { gap: Slip; answer: Frac }[];
}

// step 1: x + a = b  or  x - a = b
const s1 = (a: number, b: number, plus: boolean): PaperItem => ({
  step: 1,
  eq: `x ${plus ? "+" : "-"} ${a} = ${b}`,
  right: frac(plus ? b - a : b + a, 1),
  slips: [
    { gap: "eq-wrong-inverse", answer: frac(plus ? b + a : b - a, 1) },
    { gap: "eq-picks-number", answer: frac(a, 1) },
  ],
});
// step 2: px + q = r  or  px - q = r
const s2 = (p: number, q: number, r: number, plus: boolean): PaperItem => ({
  step: 2,
  eq: `${cx(p)} ${plus ? "+" : "-"} ${q} = ${r}`,
  right: frac(plus ? r - q : r + q, p),
  slips: [
    { gap: "eq-wrong-inverse", answer: frac(plus ? r + q : r - q, p) },
    { gap: "eq-stops-early", answer: frac(plus ? r - q : r + q, 1) },
  ],
});
// step 3: px - q = sx + t  or  px + q = sx + t
const s3 = (p: number, q: number, s: number, t: number, plus: boolean): PaperItem => ({
  step: 3,
  eq: `${cx(p)} ${plus ? "+" : "-"} ${q} = ${cx(s)} + ${t}`,
  right: frac(plus ? t - q : t + q, p - s),
  slips: [
    { gap: "eq-sign-not-flipped", answer: frac(plus ? t + q : t - q, p - s) },
    { gap: "eq-stops-early", answer: frac(plus ? t - q : t + q, 1) },
  ],
});
// step 4: k(px - q) = sx + t
const s4 = (k: number, p: number, q: number, s: number, t: number): PaperItem => ({
  step: 4,
  eq: `${k}(${cx(p)} - ${q}) = ${cx(s)} + ${t}`,
  right: frac(t + k * q, k * p - s),
  slips: [
    { gap: "eq-bracket-partial", answer: frac(t + q, k * p - s) },
    { gap: "eq-sign-not-flipped", answer: frac(t - k * q, k * p - s) },
  ],
});

export const FORM_P: PaperItem[] = [s1(6, 17, true), s1(4, 9, false), s2(3, 4, 19, true), s2(5, 6, 34, false), s3(5, 5, 2, 10, false), s3(7, 3, 3, 27, true), s4(2, 4, 3, 6, 8), s4(3, 1, 2, 2, 5)];
export const FORM_Q: PaperItem[] = [s1(5, 14, true), s1(7, 6, false), s2(4, 3, 27, true), s2(2, 5, 11, false), s3(6, 4, 2, 12, false), s3(5, 2, 2, 17, true), s4(2, 5, 2, 6, 12), s4(4, 1, 3, 2, 8)];

function answerOf(text: string): string {
  const d = detectMath(text);
  if (d.kind !== "candidate") throw new Error(`not an equation: ${text}`);
  const sol = solve(d.candidate);
  if (sol.status !== "solved" || sol.exact.length !== 1) throw new Error(`no single answer: ${text}`);
  return qToString(sol.exact[0]);
}

const norm = (eq: string) => eq.replace(/\s+/g, "").toLowerCase();
const seenInApp = new Set(
  [
    ...LEVEL_QUESTIONS.flatMap((q) => [q.eq, q.twin.eq, q.practice.replace(/^Solve\s+/i, "")]),
    READY_PRACTICE.replace(/^Solve\s+/i, ""),
    ...SAMPLE_EQUATIONS.map((s) => s.replace(/^Solve\s+/i, "")),
  ].map(norm),
);

describe("the paper forms for the pilot", () => {
  const all = [...FORM_P.map((i) => ({ form: "P", i })), ...FORM_Q.map((i) => ({ form: "Q", i }))];

  it("no equation shows a coefficient of 1 (write x, not 1x)", () => {
    for (const { i } of all) expect(i.eq).not.toMatch(/(^|[^\d])1x/);
  });
  it("each form has two items at each of the four steps", () => {
    for (const f of [FORM_P, FORM_Q]) expect(f.map((i) => i.step)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });
  it("every right answer is the exact solver's answer", () => {
    for (const { form, i } of all) expect(show(i.right), `${form} ${i.eq}`).toBe(answerOf(i.eq));
  });
  it("every right answer is a whole number, so marking is quick", () => {
    for (const { form, i } of all) expect(i.right[1], `${form} ${i.eq}`).toBe(1);
  });
  it("each slip's answer is wrong and differs from the other slip's and from the right answer", () => {
    for (const { form, i } of all) {
      const texts = [show(i.right), ...i.slips.map((s) => show(s.answer))];
      expect(new Set(texts).size, `${form} ${i.eq}: ${texts.join(" | ")}`).toBe(3);
    }
  });
  it("each slip is one the app already tracks for that step", () => {
    for (const { i } of all) {
      const inApp = LEVEL_QUESTIONS.find((q) => q.rung === i.step)!;
      const known = new Set(inApp.options.map((o) => o.gap).filter(Boolean));
      for (const s of i.slips) expect(known.has(s.gap), `${i.eq} ${s.gap}`).toBe(true);
    }
  });
  it("no equation repeats one the app shows, and none repeats across or within forms", () => {
    const eqs = all.map(({ i }) => norm(i.eq));
    expect(new Set(eqs).size).toBe(eqs.length);
    for (const e of eqs) expect(seenInApp.has(e), e).toBe(false);
  });
  it("the two forms are matched in difficulty: same shapes, same numbers of terms", () => {
    const shape = (i: PaperItem) => i.eq.replace(/\d+/g, "#").replace(/x/g, "x");
    expect(FORM_P.map((i) => i.step)).toEqual(FORM_Q.map((i) => i.step));
    expect(FORM_P.map(shape).sort()).toEqual(FORM_Q.map(shape).sort());
  });

  const OUT = process.env.PILOT_FORMS_OUT;
  it.skipIf(!OUT)("writes the printable forms and the marking key", () => {
    const sheet = (name: string, items: PaperItem[], other: string) => `
<section class="page">
  <h1>Brownie pilot: maths sheet ${name}</h1>
  <p class="meta">Code: <span class="box">__________</span> &nbsp; Date: <span class="box">__________</span> &nbsp; <b>Do not write your name.</b></p>
  <p>Solve each equation for x. Show your working. If you are not sure, write what you would try. Do not use a calculator or your phone. About 15 minutes.</p>
  <ol>${items.map((i) => `<li><span class="eq">${i.eq.replace(/-/g, "\u2212")}</span><span class="work"></span><span class="ans">x = </span></li>`).join("")}</ol>
  <p class="foot">Sheet ${name}. Other sheet is ${other}. Return this page to your tutor.</p>
</section>`;
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Brownie pilot paper forms</title><style>
@page{size:A4;margin:16mm}body{font:14px/1.5 system-ui,Segoe UI,Arial,sans-serif;color:#111}
.page{page-break-after:always;min-height:260mm}h1{font-size:20px}.meta .box{display:inline-block;border-bottom:1px solid #111;min-width:120px}
ol{padding:0;margin:18px 0;list-style:none;counter-reset:q}li{counter-increment:q;display:grid;grid-template-columns:30px 210px 1fr 120px;align-items:end;padding:14px 0;border-bottom:1px dotted #999}
li::before{content:counter(q) ".";font-weight:600}.eq{font-size:18px}.work{height:56px}.ans{font-size:16px;text-align:right;border-bottom:1px solid #111}.foot{color:#555;font-size:12px}
</style></head><body>${sheet("P", FORM_P, "Q")}${sheet("Q", FORM_Q, "P")}</body></html>`;
    const row = (i: PaperItem, n: number) => `| ${n} | ${i.step} | ${i.eq} | **${show(i.right)}** | ${i.slips.map((s) => `${show(s.answer)} = ${EQ_GAPS[s.gap].name}`).join("; ")} |`;
    const key = (name: string, items: PaperItem[]) => `## Sheet ${name}\n\n| # | Step | Equation | Right answer | Common slip answers |\n| --- | --- | --- | --- | --- |\n${items.map((i, n) => row(i, n + 1)).join("\n")}\n`;
    const md = `# Marking key: pilot paper forms P and Q

Generated from the code, so it matches the app. Every right answer was checked by the exact equation solver.

**Marking.** An item is right only if the final x is exactly right (11/2 and 5.5 are the same). Working is not marked. For a wrong item, if the answer matches a slip below, write the slip name in the margin; otherwise write "other". Blank = wrong, "blank". Mark each sheet with a score out of 8.

**Order.** Half the group sits sheet P before and Q after; half sit Q before and P after, assigned alternately by code (odd number: P first; even: Q first). This is so a harder sheet cannot look like learning.

**Codes.** The tutor writes a code on each sheet (for example T1-07: tutor 1, learner 7) and keeps the code-to-person list on paper, away from the sheets. The sheets and any data file carry the code only.

${key("P", FORM_P)}
${key("Q", FORM_Q)}
## Slip names (the same five the app tracks)

${Object.values(EQ_GAPS).map((g) => `- **${g.name}**: ${g.fix}`).join("\n")}
`;
    writeFileSync(`${OUT}/pilot-paper-forms.html`, html, "utf8");
    writeFileSync(`${OUT}/pilot-marking-key.md`, md, "utf8");
  });
});

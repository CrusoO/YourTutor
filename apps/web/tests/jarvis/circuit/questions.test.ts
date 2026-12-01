import { describe, expect, it } from "vitest";
import { TEMPLATES, generate, practiceSet, rngFor, verify, type Question } from "@/lib/jarvis/circuit/questions";

/**
 * Electricity questions from templates: every one is made from a seed, worked out, and checked a second way. The numbers of the question are
 * ours; nothing is copied from a book or a paper.
 */
describe("question templates", () => {
  it("has the template set, each with a title and a unit", () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) expect(t.title.length && t.unit.length, t.id).toBeTruthy();
  });

  it("makes the same question from the same seed, and different ones from different seeds", () => {
    for (const t of TEMPLATES) {
      expect(generate(t.id, 7), t.id).toEqual(generate(t.id, 7));
      const texts = new Set(Array.from({ length: 40 }, (_, i) => generate(t.id, i + 1).text));
      expect(texts.size, `${t.id} varies`).toBeGreaterThan(8);
    }
    expect(rngFor(3).int(0, 1000)).toBe(rngFor(3).int(0, 1000));
  });

  it("makes 500 verified questions: every instance passes the second check", () => {
    let count = 0;
    for (const t of TEMPLATES)
      for (let seed = 1; seed <= 42; seed++) {
        const q = generate(t.id, seed);
        expect(verify(q), q.id).toEqual([]);
        expect(q.text, q.id).toMatch(/\?$/);
        count++;
      }
    expect(count).toBeGreaterThanOrEqual(500);
  });

  it("keeps the answers clean: at most two decimals, positive, with a worked solution that ends on the answer", () => {
    for (const t of TEMPLATES)
      for (let seed = 1; seed <= 30; seed++) {
        const q = generate(t.id, seed);
        expect(Number.isFinite(q.answer.value) && q.answer.value > 0, q.id).toBe(true);
        expect(Math.abs(q.answer.value * 100 - Math.round(q.answer.value * 100)), q.id).toBeLessThan(1e-6);
        expect(q.solution[q.solution.length - 1], q.id).toContain(String(q.answer.value));
      }
  });

  it("catches a wrong answer, a wrong unit and a missing solution", () => {
    const q = generate("series-current", 3);
    expect(verify(q)).toEqual([]);
    expect(verify({ ...q, answer: { ...q.answer, value: q.answer.value + 1 } }).join(" ")).toMatch(/but the check gives/);
    expect(verify({ ...q, answer: { ...q.answer, unit: "V" } }).join(" ")).toMatch(/unit V is not A/);
    expect(verify({ ...q, solution: [] }).join(" ")).toMatch(/solution is missing/);
    expect(verify({ ...q, template: "nope" } as Question)).toEqual(["unknown template nope"]);
    // the circuit ones are rechecked by the solver from the givens alone: change a given and the answer no longer fits
    expect(verify({ ...q, givens: { ...q.givens, R1: q.givens.R1! + 1 } }).length).toBeGreaterThan(0);
  });

  it("builds a mixed practice set that cycles through the templates, all checked", () => {
    const set = practiceSet(24, 2);
    expect(set).toHaveLength(24);
    expect(new Set(set.map((q) => q.template)).size).toBe(TEMPLATES.length);
    expect(new Set(set.map((q) => q.id)).size).toBe(24);
    expect(() => generate("nope", 1)).toThrow();
  });
});

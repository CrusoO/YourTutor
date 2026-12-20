import { describe, expect, it } from "vitest";
import { EQ_GAPS, LEVEL_QUESTIONS } from "@/lib/jarvis/probe/level-eq";
import { fingerprint, SAMPLE_EQUATIONS, stampOf, unitLines, unitOf, UNIT_ID, FIXED_KEYS } from "@/lib/jarvis/signoff/unit";
import { copyTables } from "@/lib/jarvis/copy";

// three lines are templates by design: the equation, or the slip's fix, is filled in on screen
const TEMPLATES = new Set(["fixed.equation.hint.first", "fixed.equation.hint.near", "fixed.ui.level.wrong"]);
const texts = () => unitLines().map((l) => l.text);

describe("the lines of the equations unit", () => {
  it("cover every slip, every level question and answer, every worked example and every fixed line", () => {
    const all = texts();
    for (const g of Object.values(EQ_GAPS)) {
      expect(all).toContain(g.fix);
      expect(all).toContain(g.name);
    }
    for (const q of LEVEL_QUESTIONS) {
      for (const one of [q, q.twin]) {
        expect(all).toContain(one.ask);
        expect(all).toContain(one.right);
        for (const o of one.options) expect(all).toContain(`${o.text}|${(o as { gap?: string }).gap ?? "RIGHT"}`);
      }
    }
    const table = copyTables();
    for (const key of FIXED_KEYS) expect(all).toContain(table[key]);
    for (const e of SAMPLE_EQUATIONS) expect(unitLines().some((l) => l.label === `${e}.attempt`)).toBe(true);
  });

  it("every worked example was checked by exact calculation", () => {
    const flags = unitLines().filter((l) => l.label.endsWith(".checked"));
    expect(flags.length).toBe(SAMPLE_EQUATIONS.length);
    expect(flags.every((l) => l.text === "answer checked by exact calculation")).toBe(true);
  });

  it("have no unfilled placeholder and no missing key", () => {
    for (const l of unitLines()) {
      expect(l.text.trim().length, l.label).toBeGreaterThan(0);
      expect(l.text, l.label).not.toMatch(/^(equation|ui|session)\.[a-z_.0-9]+$/); // a key that was not found
      if (!TEMPLATES.has(l.label)) expect(l.text, l.label).not.toMatch(/\{\w+\}/); // an unfilled placeholder
    }
  });

  it("the check line is said once", () => {
    const checks = unitLines().filter((l) => l.text.startsWith("Check:"));
    expect(checks.length).toBeGreaterThan(0);
    for (const c of checks) expect(c.text.toLowerCase().split("both sides").length - 1, c.label).toBe(1);
  });
});

describe("the stamp", () => {
  it("is the same every time, and 16 hex characters", async () => {
    const a = await fingerprint(unitLines());
    const b = await fingerprint(unitLines());
    expect(a).toBe(b);
    expect(stampOf(a!)).toMatch(/^[0-9a-f]{16}$/);
  });

  it("changes when any one line changes, even by a single character", async () => {
    const base = await fingerprint(unitLines());
    const lines = unitLines();
    for (const i of [0, Math.floor(lines.length / 2), lines.length - 1]) {
      const edited = lines.map((l, j) => (j === i ? { ...l, text: l.text + "." } : l));
      expect(await fingerprint(edited), `line ${i}`).not.toBe(base);
    }
  });

  it("changes when a line is added or removed, or the order changes", async () => {
    const base = await fingerprint(unitLines());
    const lines = unitLines();
    expect(await fingerprint(lines.slice(1))).not.toBe(base);
    expect(await fingerprint([...lines, { group: "x", label: "extra", text: "more", review: true }])).not.toBe(base);
    expect(await fingerprint([lines[1], lines[0], ...lines.slice(2)])).not.toBe(base);
  });
});

describe("which lessons the sign-off is for", () => {
  const lesson = (family: string, kind?: string) => ({ family, problem: { extra: (kind ? { kind } : {}) as Record<string, string | number> } });
  it("only a single-letter linear equation, not quadratics, systems, sums or other families", () => {
    expect(unitOf(lesson("equation", "linear_equation"))).toBe(UNIT_ID);
    for (const kind of ["quadratic_equation", "polynomial_equation", "linear_system", "arithmetic"]) expect(unitOf(lesson("equation", kind))).toBeNull();
    for (const family of ["mirror", "lens", "formula", "scene"]) expect(unitOf(lesson(family, "linear_equation"))).toBeNull();
  });
});

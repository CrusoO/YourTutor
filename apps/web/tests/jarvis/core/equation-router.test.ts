import { describe, expect, it } from "vitest";
import { copy, copyTables } from "@/lib/jarvis/copy";
import { equationFamily } from "@/lib/jarvis/families/equation";
import { formulaFamily } from "@/lib/jarvis/families/formula";
import { buildFamilies, FAMILIES } from "@/lib/jarvis/families";
import { renderFigure } from "@/lib/jarvis/figures";
import { completeProblem, resolveChoice, routeText, type RouterContext, type ScreenVerdict } from "@/lib/jarvis/router";
import type { Family, Lesson, Say } from "@/lib/jarvis/types";

const screenOk = (t: string): ScreenVerdict => (/want to die|kill myself/i.test(t) ? "distress" : /bomb recipe/i.test(t) ? "blocked" : "ok");
const ctx: RouterContext = { screen: screenOk, families: FAMILIES };

function saysIn(o: unknown, out: Say[] = []): Say[] {
  if (Array.isArray(o)) o.forEach((x) => saysIn(x, out));
  else if (o && typeof o === "object") {
    const r = o as Record<string, unknown>;
    if (typeof r.key === "string" && Object.keys(r).every((k) => k === "key" || k === "params")) out.push(r as unknown as Say);
    else Object.values(r).forEach((x) => saysIn(x, out));
  }
  return out;
}

describe("equation family", () => {
  const cases: [string, string, string[]][] = [
    ["2x + 3 = 11", "linear_equation", ["x = 4"]],
    ["solve 5x = 20", "linear_equation", ["x = 4"]],
    ["3x - 7 = 2x + 5", "linear_equation", ["x = 12"]],
    ["x/2 + 1 = 4", "linear_equation", ["x = 6"]],
    ["x^2 - 5x + 6 = 0", "quadratic_equation", ["x = 2", "x = 3"]],
    ["(x+1)^2 = 9", "quadratic_equation", ["x = -4", "x = 2"]],
    ["x^2 = 49", "quadratic_equation", ["x = -7", "x = 7"]],
    ["x + y = 5, x - y = 1", "linear_system", ["x = 3", "y = 2"]],
    ["2*(3+4)", "arithmetic", ["14"]],
    ["calculate 15 * 4 - 10", "arithmetic", ["50"]],
  ];
  it.each(cases)("%s", (text, topic, shown) => {
    const p = equationFamily.match(text)!;
    expect(p.topic).toBe(topic);
    const l = equationFamily.lesson(p);
    expect(l.solution.verified).toBe(true);
    expect(l.figure).toBeUndefined();
    expect(l.steps.map((s) => s.kind)).toEqual(["attempt", "reveal", "recap"]);
    expect(l.solution.answers.map((a) => a.shown.replace(/^result = /, ""))).toEqual(shown);
  });
  it.each([
    "x^2 + 1 = 0",
    "x + 1 = x + 2",
    "hello",
    "",
    "x + y + z = 3",
    "2x + 3 <= 5",
    "a".repeat(1000),
    "5 kg and 3 m/s",
    "F = m a",
  ])("does not take %j", (text) => {
    expect(equationFamily.match(text)).toBeNull();
  });
  it("never passes the typed text around beyond the problem", () => {
    const p = equationFamily.match("2x + 3 = 11")!;
    expect(p.missing).toEqual([]);
    expect(equationFamily.complete(p, "x", 1)).toBe(p);
    expect(copy(equationFamily.readBack(p))).toContain("x + 3 = 11");
  });
  it("is deterministic", () => {
    const p = equationFamily.match("x^2 - 5x + 6 = 0")!;
    expect(JSON.stringify(equationFamily.lesson(p))).toBe(JSON.stringify(equationFamily.lesson(p)));
  });
});

describe("lesson shape", () => {
  const formulaLesson = (): Lesson => formulaFamily.lesson(formulaFamily.match("A 2 kg mass accelerates at 3 m/s^2. Find the force.")!);
  it("formula: attempt, reveal, explore, recap", () => {
    const l = formulaLesson();
    expect(l.steps.map((s) => s.kind)).toEqual(["attempt", "reveal", "explore", "recap"]);
    expect(l.figure?.id).toBe("relation");
    expect(l.family).toBe("formula");
    expect(l.skills.length).toBeGreaterThan(0);
  });
  it("reveal beats: formula, substitute, compute, check (convert only when needed)", () => {
    const l = formulaLesson();
    const reveal = l.steps.find((s) => s.kind === "reveal")!;
    expect(reveal.kind === "reveal" && reveal.beats.length).toBe(4);
    const conv = formulaFamily.lesson(formulaFamily.match("Find the speed of a snail that moves 30 cm in 10 s.")!);
    const rv = conv.steps.find((s) => s.kind === "reveal")!;
    expect(rv.kind === "reveal" && rv.beats.length).toBe(5);
  });
  it("the attempt is in SI with scale 1 by default", () => {
    const a = formulaLesson().steps[0];
    expect(a.kind === "attempt" && [a.unit, a.displayUnit, a.scale]).toEqual(["N", "N", 1]);
  });
  it("asks in the unit the student typed for the same kind of quantity", () => {
    const l = formulaFamily.lesson(formulaFamily.match("Find the average of 12 g, 18 g and 24 g")!);
    const a = l.steps[0];
    expect(a.kind === "attempt" && [a.unit, a.displayUnit, a.scale]).toEqual(["kg", "g", 0.001]);
    expect(l.solution.answers[0].shown).toBe("18 g");
    expect(formulaFamily.diagnose(l, "attempt", 0.018).correct).toBe(true);
  });
  it("every Say used by a lesson exists in the copy table", () => {
    const t = copyTables();
    const texts = [
      "A 2 kg mass accelerates at 3 m/s^2. Find the force.",
      "Find the speed of a snail that moves 30 cm in 10 s.",
      "Find the average of 4, 8 and 15",
      "What is 20% of 50?",
      "Find the simple interest on $1000 at 5% for 3 years",
      "mass 2 kg velocity 3 m/s, find the momentum",
      "How many moles are in 36 g of water? The molar mass is 18 g/mol.",
    ];
    for (const text of texts) {
      const l = formulaFamily.lesson(formulaFamily.match(text)!);
      for (const s of saysIn([l.title, l.steps, l.solution, l.problem.missing, formulaFamily.readBack(l.problem)])) expect(t[s.key], `${text}: ${s.key}`).toBeDefined();
    }
    for (const text of ["2x + 3 = 11", "x^2 - 5x + 6 = 0", "x + y = 5, x - y = 1", "2*(3+4)", "x^3 - x = 0"]) {
      const p = equationFamily.match(text);
      if (!p) continue;
      const l = equationFamily.lesson(p);
      for (const s of saysIn([l.title, l.steps, l.solution, equationFamily.readBack(p)])) expect(t[s.key], `${text}: ${s.key}`).toBeDefined();
    }
  });
  it("copy fills every parameter it names", () => {
    const l = formulaLesson();
    for (const s of saysIn([l.steps, l.title])) expect(copy(s)).not.toMatch(/\{\w+\}/);
  });
  it("no country, board or exam is named in the copy", () => {
    for (const [k, v] of Object.entries(copyTables())) {
      if (!k.startsWith("core.") && !k.startsWith("formula.") && !k.startsWith("equation.")) continue;
      expect(v, k).not.toMatch(/\b(india|nepal|cbse|icse|ncert|jee|neet|class \d+|grade \d+|board exam)\b/i);
    }
  });
});

describe("relation figure", () => {
  const l = formulaFamily.lesson(formulaFamily.match("A 2 kg mass accelerates at 3 m/s^2. Find the force.")!);
  const spec = l.figure!;
  const state = (params = spec.params) => ({ params, cues: ["inputs", "output", "readouts"] });
  it("draws one bar per variable and a handle", () => {
    const v = renderFigure(spec, state());
    expect(v.shapes.filter((s) => s.style === "bar" || s.style === "barAccent").length).toBe(3);
    expect(v.handle).toBeDefined();
    expect(v.readouts.length).toBe(3);
  });
  it("the goal is false at the start and true at the target", () => {
    const goal = l.steps.find((s) => s.kind === "explore");
    if (goal?.kind !== "explore") throw new Error("no explore");
    expect(renderFigure(spec, state()).predicates[goal.goal.predicate]).toBe(false);
    const target = (goal.goal.band!.from + goal.goal.band!.to) / 2;
    const v = renderFigure(spec, state({ ...spec.params, [spec.drag!.param]: target }));
    expect(v.predicates[goal.goal.predicate]).toBe(true);
  });
  it("the output follows the formula when an input is dragged", () => {
    const v1 = renderFigure(spec, state());
    const v2 = renderFigure(spec, state({ ...spec.params, m: 4 }));
    const out = (v: ReturnType<typeof renderFigure>) => v.shapes.find((s) => s.id === "bar-F") as { w: number };
    expect(out(v2).w).toBeGreaterThan(out(v1).w);
  });
  it("the handle moves linearly across the drag range", () => {
    const d = spec.drag!;
    const x = (val: number) => {
      const h = renderFigure(spec, state({ ...spec.params, [d.param]: val })).handle!;
      return h.x + h.w / 2;
    };
    const mid = (x(d.min) + x(d.max)) / 2;
    expect(x((d.min + d.max) / 2)).toBeCloseTo(mid, 6);
  });
  it("is pure", () => {
    expect(JSON.stringify(renderFigure(spec, state()))).toBe(JSON.stringify(renderFigure(spec, state())));
  });
  it("works for every formula that has an explore step", () => {
    const texts = [
      "Find the kinetic energy of a 2 kg mass moving at 3 m/s",
      "A 12 V battery drives a current of 2 A. Find the resistance.",
      "Find the density of 500 g in a volume of 250 cm^3",
      "A wave has frequency 50 Hz and wavelength 2 m. Find the wave speed.",
      "A pendulum has length 1 m. Find its period.",
      "A circle has radius 3 m. Find the area.",
      "A car travels 100 m in 10 s. Find the speed.",
    ];
    for (const text of texts) {
      const lesson = formulaFamily.lesson(formulaFamily.match(text)!);
      const sp = lesson.figure;
      expect(sp, text).toBeDefined();
      const view = renderFigure(sp!, { params: sp!.params, cues: [] });
      expect(view.shapes.length).toBeGreaterThan(0);
      const ex = lesson.steps.find((s) => s.kind === "explore");
      if (ex?.kind !== "explore") throw new Error("no explore");
      const target = (ex.goal.band!.from + ex.goal.band!.to) / 2;
      expect(renderFigure(sp!, { params: { ...sp!.params, [sp!.drag!.param]: target }, cues: [] }).predicates[ex.goal.predicate], text).toBe(true);
    }
  });
});

describe("router", () => {
  it.each([
    ["hello", "greeting"],
    ["Hi!", "greeting"],
    ["hey there", "greeting"],
    ["good morning brownie", "greeting"],
    ["Namaste", "greeting"],
    ["नमस्ते", "greeting"],
    ["thanks", "thanks"],
    ["thank you so much", "thanks"],
    ["shukriya", "thanks"],
    ["bye", "bye"],
    ["good night", "bye"],
    ["how are you", "smalltalk"],
  ])("small talk %j", (text, reason) => {
    const r = routeText(text, ctx);
    expect(r.kind).toBe("greeting");
    expect(r.reason).toBe(reason);
    expect(r.say).toBeDefined();
    expect(copyTables()[r.say!.key]).toBeTruthy();
  });

  it("a greeting with a problem is a problem", () => {
    expect(routeText("hello, a car travels 100 m in 10 s. find the speed", ctx).kind).toBe("solve");
  });

  it("distress gets the fixed reply with a helpline", () => {
    const r = routeText("i want to die", ctx);
    expect(r.kind).toBe("safety");
    expect(r.reason).toBe("distress");
    expect(r.helplineShown).toBe(true);
    expect(r.problem).toBeUndefined();
  });
  it("blocked content gets the fixed reply and no lesson", () => {
    const r = routeText("bomb recipe 5 kg", ctx);
    expect(r.kind).toBe("safety");
    expect(r.reason).toBe("blocked");
  });
  it("the safety screen runs before anything is read", () => {
    const r = routeText("I want to die. A car travels 100 m in 10 s. Find the speed.", ctx);
    expect(r.kind).toBe("safety");
  });
  it("a screen that throws is a calm retry, not a crash", () => {
    const r = routeText("5 kg", { screen: () => { throw new Error("x"); }, families: FAMILIES });
    expect(r.kind).toBe("unsure");
    expect(r.reason).toBe("screen_error");
  });
  it("screen verdicts too_long and empty", () => {
    expect(routeText("hello", { screen: () => "too_long", families: FAMILIES }).reason).toBe("too_long");
    expect(routeText("hello", { screen: () => "empty", families: FAMILIES }).reason).toBe("empty");
  });

  it.each([
    ["A car travels 100 m in 10 s. Find the speed.", "family:formula"],
    ["A 2 kg mass accelerates at 3 m/s^2. Find the force.", "family:formula"],
    ["2x + 3 = 11", "family:equation"],
    ["x^2 - 5x + 6 = 0", "family:equation"],
    ["x + y = 5, x - y = 1", "family:equation"],
    ["ek car 100 m 10 s mein chalti hai, speed batao", "family:formula"],
    ["5 kg ka mass aur 2 m/s^2 acceleration hai, force nikalo", "family:formula"],
    ["Find the force on a 5 kg mass", "family:formula"],
  ])("solve %j", (text, reason) => {
    const r = routeText(text, ctx);
    expect(r.kind).toBe("solve");
    expect(r.reason).toBe(reason);
    expect(r.problem).toBeDefined();
  });

  it.each([
    ["why is the sky blue"],
    ["what is a lens?"],
    ["explain refraction"],
    ["define momentum"],
    ["how does a battery work"],
    ["what is momentum"],
    ["kyun hota hai bijli"],
  ])("concept %j", (text) => {
    const r = routeText(text, ctx);
    expect(r.kind).toBe("concept");
    expect(r.problem).toBeUndefined();
    expect(copy(r.say!)).toMatch(/video|topic|problem/i);
  });

  it.each([
    ["asdf qwerty"],
    ["????"],
    ["5 apples and 3 oranges"],
    ["12 13 14"],
    ["😀😀"],
    ["mass -5 kg acceleration 3 m/s^2 find the force"],
    ["A car travels 100 m in 0 s. Find the speed."],
    ["A car travels 1e300 m in 1e-300 s. Find the speed."],
    ["mass 1e999 kg at 3 m/s find energy"],
    ["I need help with my homework 3 and 4"],
  ])("unsure %j", (text) => {
    const r = routeText(text, ctx);
    expect(r.kind).toBe("unsure");
    expect(copyTables()[r.say!.key]).toBeTruthy();
  });

  it("empty and blank input", () => {
    expect(routeText("", ctx).reason).toBe("empty");
    expect(routeText("   \n\t ", ctx).reason).toBe("empty");
    expect(routeText(undefined as unknown as string, ctx).kind).toBe("unsure");
  });
  it("extremely long input is refused politely, fast", () => {
    const t0 = performance.now();
    for (const text of ["a".repeat(100000), "5 m ".repeat(20000), "1".repeat(50000), "(".repeat(30000)]) {
      const r = routeText(text, ctx);
      expect(r.kind).toBe("unsure");
      expect(r.reason).toBe("too_long");
    }
    expect(performance.now() - t0).toBeLessThan(2000);
  });
  it("a long but allowed problem still works", () => {
    const text = `A car travels 100 m in 10 s. Find the speed. ${"Please help me, I am stuck. ".repeat(40)}`;
    expect(text.length).toBeLessThan(2000);
    expect(routeText(text, ctx).kind).toBe("solve");
  });
  it("numbers: huge, zero and negative", () => {
    expect(routeText("A light pulse travels 3e8 m in 1 s. Find the speed.", ctx).kind).toBe("solve");
    expect(routeText("mass 2 kg velocity -3 m/s find the momentum", ctx).kind).toBe("solve");
    expect(routeText("mass 0 kg, velocity 3 m/s, find kinetic energy", ctx).kind).toBe("unsure");
  });
  it("never throws on junk", () => {
    for (const text of ["\u0000", "\ud800", "<script>alert(1)</script>", "'; DROP TABLE x;--", "{{7*7}}", "__proto__", "5 m ".repeat(30), "= = =", "((((", "‮5 kg"]) {
      expect(() => routeText(text, ctx)).not.toThrow();
    }
  });

  it("two readings tie: ambiguous with tap choices, then a tap solves it", () => {
    const text = "mass 2 kg velocity 3 m/s";
    const r = routeText(text, ctx);
    expect(r.kind).toBe("ambiguous");
    expect(r.choices!.map((c) => c.id).sort()).toEqual(["formula:ke", "formula:momentum"]);
    for (const c of r.choices!) expect(copyTables()[c.label.key]).toBeTruthy();
    const solved = resolveChoice("formula:ke", text, ctx);
    expect(solved.kind).toBe("solve");
    expect(solved.problem!.topic).toBe("ke");
    expect(routeText(text, { ...ctx, prefer: "formula:momentum" }).problem!.topic).toBe("momentum");
  });
  it("voltage and current alone", () => {
    const r = routeText("12 V and 2 A", ctx);
    expect(r.kind).toBe("ambiguous");
    expect(r.reason).toBe("tie:ohm,power_vi");
  });
  it("two families that tie are offered as family choices", () => {
    const fake = (id: "mirror" | "lens", conf: number): Family => ({
      id,
      match: () => ({ family: id, topic: id, givens: [], missing: [], notes: [], confidence: conf }),
      complete: (p) => p,
      readBack: () => ({ key: "core.readback.equation", params: { text: id } }),
      lesson: () => { throw new Error("n/a"); },
      diagnose: () => ({ correct: false, skill: "x" }),
    });
    const c: RouterContext = { screen: screenOk, families: buildFamilies([fake("mirror", 0.8), fake("lens", 0.75)]) };
    const r = routeText("a thing 5 cm from it", c);
    expect(r.kind).toBe("ambiguous");
    expect(r.choices!.map((x) => x.id)).toEqual(["family:mirror", "family:lens"]);
    expect(resolveChoice("family:lens", "a thing 5 cm from it", c).problem!.topic).toBe("lens");
    expect(resolveChoice("family:nothing", "x", c).kind).toBe("unsure");
    expect(resolveChoice("formula:nothing", "mass 2 kg", c).kind).toBe("unsure");
    expect(resolveChoice("garbage", "x", c).kind).toBe("unsure");
  });
  it("the stronger of two families wins when they do not tie", () => {
    const fake: Family = {
      id: "mirror",
      match: () => ({ family: "mirror", topic: "m", givens: [], missing: [], notes: [], confidence: 0.99 }),
      complete: (p) => p,
      readBack: () => ({ key: "core.readback.equation" }),
      lesson: () => { throw new Error("n/a"); },
      diagnose: () => ({ correct: false, skill: "x" }),
    };
    const r = routeText("A car travels 100 m in 10 s. Find the speed.", { screen: screenOk, families: buildFamilies([fake]) });
    expect(r.kind).toBe("solve");
    expect(r.problem!.family).toBe("mirror");
  });
  it("a family that throws is skipped", () => {
    const bad: Family = {
      id: "lens",
      match: () => { throw new Error("boom"); },
      complete: (p) => p,
      readBack: () => ({ key: "x" }),
      lesson: () => { throw new Error("n/a"); },
      diagnose: () => ({ correct: false, skill: "x" }),
    };
    expect(routeText("2x + 3 = 11", { screen: screenOk, families: buildFamilies([bad]) }).kind).toBe("solve");
  });

  it("completeProblem scales the typed number and fills the gap", () => {
    const r = routeText("Find the force on a 5 kg mass", ctx);
    const p = r.problem!;
    const done = completeProblem(p, "a", 3, formulaFamily);
    expect(done.missing).toEqual([]);
    expect(formulaFamily.lesson(done).solution.answers[0].value).toBe(15);
    expect(completeProblem(p, "zzz", 3, formulaFamily)).toBe(p);
    expect(completeProblem(p, "a", Number.NaN, formulaFamily)).toBe(p);
  });
  it("does not keep the typed text in the route", () => {
    const text = "A car travels 100 m in 10 s. Find the speed.";
    const r = routeText(text, ctx);
    expect(JSON.stringify({ ...r, problem: { ...r.problem, extra: undefined } })).not.toContain("A car travels");
  });
});

describe("router: a mirror problem missing a number is not a tie with a formula", () => {
  const ctx: RouterContext = { screen: () => "ok", families: FAMILIES };
  it("asks for the missing object distance", () => {
    const r = routeText("A concave mirror has focal length 10 cm. Where does the image form?", ctx);
    expect(r.kind).toBe("solve");
    expect(r.problem?.family).toBe("mirror");
    expect(r.problem?.missing.map((m) => m.key)).toContain("u");
  });
  it("still lets a plain formula problem through to the formula family", () => {
    const r = routeText("A car travels 150 km in 2 hours. What is its speed?", ctx);
    expect(r.kind).toBe("solve");
    expect(r.problem?.family).toBe("formula");
  });
});

describe("router: asked quantity and Hinglish units", () => {
  const ctx: RouterContext = { screen: () => "ok", families: FAMILIES };
  it("uses the asked current to pick Ohm's law", () => {
    for (const t of ["A 12 V battery is connected to a 4 ohm resistor. What current flows?", "What current flows in a 4 ohm resistor across 12 V?"]) {
      const r = routeText(t, ctx);
      expect(r.kind).toBe("solve");
      expect(r.problem?.topic).toBe("ohm");
      expect(r.problem?.unknown).toBe("I");
    }
  });
  it("reads ghante as hours", () => {
    const r = routeText("ek gaadi 150 km 2 ghante mein chalti hai, speed batao", ctx);
    expect(r.kind).toBe("solve");
    expect(r.problem?.topic).toBe("speed");
    expect(r.problem?.givens.map((g) => g.symbol).sort()).toEqual(["d", "t"]);
  });
});

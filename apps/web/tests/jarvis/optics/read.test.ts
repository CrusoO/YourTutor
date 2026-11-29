import { describe, expect, it } from "vitest";
import { lensFamily } from "@/lib/jarvis/families/lens";
import { mirrorFamily } from "@/lib/jarvis/families/mirror";
import type { ParsedProblem } from "@/lib/jarvis/types";

function sym(p: ParsedProblem, s: string): number | undefined {
  return p.givens.find((g) => g.symbol === s)?.value;
}

type Case = { text: string; kind: string; f?: number; u?: number; unknown: string; missing?: string[] };

const mirrorCases: Case[] = [
  { text: "A candle is placed 30 cm in front of a concave mirror of focal length 10 cm. Where does the image form?", kind: "concave", f: 0.1, u: 0.3, unknown: "v" },
  { text: "An object stands 15 cm from a concave mirror. The focal length is 20 cm.", kind: "concave", f: 0.2, u: 0.15, unknown: "v" },
  { text: "A concave mirror has f = 12 cm. An object is 12 cm from it.", kind: "concave", f: 0.12, u: 0.12, unknown: "v" },
  { text: "concave mirror f=10cm u=25cm", kind: "concave", f: 0.1, u: 0.25, unknown: "v" },
  { text: "Concave mirror, focal length 0.2 m, object at 0.5 m", kind: "concave", f: 0.2, u: 0.5, unknown: "v" },
  { text: "A concave mirror of focal length 100 mm has an object 250 mm away.", kind: "concave", f: 0.1, u: 0.25, unknown: "v" },
  { text: "The radius of curvature of a concave mirror is 24 cm. An object is placed 40 cm in front of it.", kind: "concave", f: 0.12, u: 0.4, unknown: "v" },
  { text: "A convex mirror has focal length 15 cm. An object is 30 cm in front of it.", kind: "convex", f: -0.15, u: 0.3, unknown: "v" },
  { text: "convex mirror with f = 20 cm, object distance 60 cm", kind: "convex", f: -0.2, u: 0.6, unknown: "v" },
  { text: "An object placed at a distance of 25 cm from a concave mirror whose focal length is 10 cm", kind: "concave", f: 0.1, u: 0.25, unknown: "v" },
  { text: "A diverging mirror of focal length 12 cm; the object is 36 cm away", kind: "convex", f: -0.12, u: 0.36, unknown: "v" },
  { text: "u = 30 cm, f = 10 cm, concave mirror", kind: "concave", f: 0.1, u: 0.3, unknown: "v" },
  { text: "A 2 cm tall object is 30 cm in front of a concave mirror with f = 10 cm. Find the magnification.", kind: "concave", f: 0.1, u: 0.3, unknown: "m" },
  { text: "Concave mirror: focal length 10 centimetres, object 30 centimetres away.", kind: "concave", f: 0.1, u: 0.3, unknown: "v" },
  { text: "A concave mirror has a focal length of 0.1 metres. The object is 0.3 metres from it.", kind: "concave", f: 0.1, u: 0.3, unknown: "v" },
  { text: "converging mirror f 10 cm, object 30 cm from it", kind: "concave", f: 0.1, u: 0.3, unknown: "v" },
  { text: "A mirror of focal length 10 cm and object distance 30 cm", kind: "concave", f: 0.1, u: 0.3, unknown: "v" },
];

describe("mirror: reading typed problems", () => {
  it.each(mirrorCases)("$text", ({ text, kind, f, u, unknown }) => {
    const p = mirrorFamily.match(text);
    expect(p).not.toBeNull();
    const q = p as ParsedProblem;
    expect(q.family).toBe("mirror");
    expect(q.extra?.kind).toBe(kind);
    expect(q.missing).toEqual([]);
    expect(sym(q, "f")).toBeCloseTo(f as number, 9);
    expect(sym(q, "u")).toBeCloseTo(u as number, 9);
    expect(q.unknown).toBe(unknown);
    expect(q.confidence).toBeGreaterThan(0.5);
  });

  it("keeps the unit the student typed", () => {
    const p = mirrorFamily.match("concave mirror f=100 mm, object 250 mm away") as ParsedProblem;
    expect(p.extra?.unit).toBe("mm");
    expect(p.extra?.unitScale).toBe(0.001);
  });

  it("reads the object height", () => {
    const p = mirrorFamily.match("A 2 cm tall object is 30 cm in front of a concave mirror with f = 10 cm.") as ParsedProblem;
    expect(sym(p, "h")).toBeCloseTo(0.02, 9);
  });

  it("shows what was typed", () => {
    const p = mirrorFamily.match("concave mirror f = 10 cm, u = 30 cm") as ParsedProblem;
    expect(p.givens.find((g) => g.symbol === "f")?.shown).toBe("10 cm");
    expect(p.givens.find((g) => g.symbol === "u")?.shown).toBe("30 cm");
    expect(p.givens.every((g) => g.unit === "m")).toBe(true);
  });

  it("notes are copy keys, never English", () => {
    const p = mirrorFamily.match("concave mirror f = 10 cm, u = 30 cm") as ParsedProblem;
    expect(p.notes.length).toBeGreaterThan(0);
    expect(p.notes.every((n) => n.startsWith("optics.how."))).toBe(true);
  });

  it("reads a minus sign on u as the textbook sign convention", () => {
    const p = mirrorFamily.match("concave mirror f = -10 cm, u = -30 cm") as ParsedProblem;
    expect(p.extra?.kind).toBe("concave");
    expect(sym(p, "f")).toBeCloseTo(0.1, 9);
    expect(sym(p, "u")).toBeCloseTo(0.3, 9);
  });

  it("without a kind word, a negative f means convex", () => {
    const p = mirrorFamily.match("A mirror has f = -10 cm and the object is at u = 30 cm") as ParsedProblem;
    expect(p.extra?.kind).toBe("convex");
    expect(sym(p, "f")).toBeCloseTo(-0.1, 9);
    expect(p.notes).toContain("optics.how.kind_assumed");
  });

  it("assumes concave and says so when nothing names the kind", () => {
    const p = mirrorFamily.match("A mirror has focal length 10 cm and the object is 30 cm away") as ParsedProblem;
    expect(p.extra?.kind).toBe("concave");
    expect(p.extra?.assumed).toBe(1);
  });

  it("numbers without a unit are read as cm and the note says so", () => {
    const p = mirrorFamily.match("concave mirror f = 10, u = 30") as ParsedProblem;
    expect(sym(p, "f")).toBeCloseTo(0.1, 9);
    expect(p.notes).toContain("optics.how.no_unit");
  });
});

describe("mirror: missing values", () => {
  it("asks for the object distance when only f is typed", () => {
    const p = mirrorFamily.match("A concave mirror has a focal length of 15 cm.") as ParsedProblem;
    expect(p.missing.map((m) => m.key)).toEqual(["u"]);
    expect(p.missing[0].displayUnit).toBe("cm");
    expect(p.missing[0].scale).toBe(0.01);
    expect(p.missing[0].unit).toBe("m");
    expect(p.missing[0].label.key).toBe("optics.ask.u");
  });
  it("asks for f when only u is typed", () => {
    const p = mirrorFamily.match("A candle is 30 cm in front of a concave mirror.") as ParsedProblem;
    expect(p.missing.map((m) => m.key)).toEqual(["f"]);
  });
  it("complete() fills one value and clears the question", () => {
    const p = mirrorFamily.match("A concave mirror has a focal length of 15 cm.") as ParsedProblem;
    const done = mirrorFamily.complete(p, "u", 0.45);
    expect(done.missing).toEqual([]);
    expect(sym(done, "u")).toBeCloseTo(0.45, 9);
    expect(done.givens.find((g) => g.symbol === "u")?.shown).toBe("45 cm");
    expect(() => mirrorFamily.lesson(done)).not.toThrow();
  });
  it("complete() gives f the right sign for a convex mirror", () => {
    const p = mirrorFamily.match("A convex mirror has the object 30 cm in front of it.") as ParsedProblem;
    const done = mirrorFamily.complete(p, "f", 0.1);
    expect(sym(done, "f")).toBeCloseTo(-0.1, 9);
  });
  it("complete() ignores a key that is not missing", () => {
    const p = mirrorFamily.match("concave mirror f = 10 cm, u = 30 cm") as ParsedProblem;
    expect(mirrorFamily.complete(p, "u", 0.5)).toBe(p);
  });
  it("lesson() throws while a value is missing", () => {
    const p = mirrorFamily.match("A concave mirror has a focal length of 15 cm.") as ParsedProblem;
    expect(() => mirrorFamily.lesson(p)).toThrow();
  });
  it("asks in the unit the student used", () => {
    const p = mirrorFamily.match("A concave mirror has a focal length of 150 mm.") as ParsedProblem;
    expect(p.missing[0].displayUnit).toBe("mm");
    expect(p.missing[0].scale).toBe(0.001);
  });
});

describe("mirror: reverse problems", () => {
  it("finds f from u and v", () => {
    const p = mirrorFamily.match("An object is 30 cm from a concave mirror and a real image forms at v = 15 cm. Find the focal length.") as ParsedProblem;
    expect(p.unknown).toBe("f");
    expect(sym(p, "u")).toBeCloseTo(0.3, 9);
    expect(sym(p, "v")).toBeCloseTo(0.15, 9);
    expect(sym(p, "f")).toBeUndefined();
  });
  it("finds f from u and v given in words", () => {
    const p = mirrorFamily.match("A concave mirror forms an image 60 cm from the mirror of an object placed 20 cm in front of it. What is its focal length?") as ParsedProblem;
    expect(p.unknown).toBe("f");
    expect(sym(p, "u")).toBeCloseTo(0.2, 9);
    expect(sym(p, "v")).toBeCloseTo(0.6, 9);
  });
  it("finds u from f and v", () => {
    const p = mirrorFamily.match("A concave mirror of focal length 10 cm forms a real image at v = 30 cm. How far is the object?") as ParsedProblem;
    expect(p.unknown).toBe("u");
    expect(sym(p, "f")).toBeCloseTo(0.1, 9);
    expect(sym(p, "v")).toBeCloseTo(0.3, 9);
  });
  it("a virtual image word makes v negative", () => {
    const p = mirrorFamily.match("A concave mirror has f = 10 cm. A virtual image forms with v = 20 cm. Find u.") as ParsedProblem;
    expect(sym(p, "v")).toBeCloseTo(-0.2, 9);
    expect(p.unknown).toBe("u");
  });
  it("rejects numbers that contradict the named device", () => {
    expect(mirrorFamily.match("A convex mirror forms a real image at v = 15 cm of an object u = 30 cm away")).toBeNull();
  });
  it("without a kind word, a negative computed f means convex", () => {
    const p = mirrorFamily.match("An object is 30 cm from a mirror and its virtual image is at v = 10 cm. Find f.") as ParsedProblem;
    expect(p.extra?.kind).toBe("convex");
    expect(sym(p, "u")).toBeCloseTo(0.3, 9);
  });
});

describe("mirror: things that are not ours", () => {
  it.each([
    "hello there",
    "solve 2x + 3 = 11",
    "What is a concave mirror used for?",
    "A plane mirror is 30 cm away from me. Where is my image?",
    "A flat mirror and an object 20 cm away",
    "A convex lens has f = 10 cm and the object is 30 cm away",
    "a lens and a mirror, f = 10 cm, u = 30 cm",
    "concave and convex mirror comparison f = 10 cm",
    "",
  ])("returns null for %j", (text) => {
    expect(mirrorFamily.match(text)).toBeNull();
  });
  it("rejects absurd lengths", () => {
    expect(mirrorFamily.match("concave mirror f = 0 cm, u = 30 cm")).toBeNull();
    expect(mirrorFamily.match("concave mirror f = 10 cm, u = 0 cm")).toBeNull();
  });
});

const lensCases: Case[] = [
  { text: "A convex lens has focal length 10 cm. An object is placed 30 cm in front of it.", kind: "convex", f: 0.1, u: 0.3, unknown: "v" },
  { text: "A concave lens has a focal length of 15 cm. An object stands 30 cm from the lens.", kind: "concave", f: -0.15, u: 0.3, unknown: "v" },
  { text: "convex lens f = 20 cm, u = 25 cm", kind: "convex", f: 0.2, u: 0.25, unknown: "v" },
  { text: "A converging lens of focal length 12 cm and an object 36 cm away", kind: "convex", f: 0.12, u: 0.36, unknown: "v" },
  { text: "A diverging lens, f = 10 cm, object at 20 cm", kind: "concave", f: -0.1, u: 0.2, unknown: "v" },
  { text: "A lens of focal length 5 cm has an object 8 cm in front of it", kind: "convex", f: 0.05, u: 0.08, unknown: "v" },
  { text: "Convex lens: focal length 0.1 m, object distance 0.15 m", kind: "convex", f: 0.1, u: 0.15, unknown: "v" },
  { text: "Concave lens f = -10 cm, u = 30 cm", kind: "concave", f: -0.1, u: 0.3, unknown: "v" },
  { text: "A 3 cm tall object is placed 30 cm from a convex lens of f = 10 cm. What is the magnification?", kind: "convex", f: 0.1, u: 0.3, unknown: "m" },
  { text: "convex lens of focal length 150 mm, object 450 mm in front", kind: "convex", f: 0.15, u: 0.45, unknown: "v" },
];

describe("lens: reading typed problems", () => {
  it.each(lensCases)("$text", ({ text, kind, f, u, unknown }) => {
    const p = lensFamily.match(text) as ParsedProblem;
    expect(p).not.toBeNull();
    expect(p.family).toBe("lens");
    expect(p.extra?.kind).toBe(kind);
    expect(p.missing).toEqual([]);
    expect(sym(p, "f")).toBeCloseTo(f as number, 9);
    expect(sym(p, "u")).toBeCloseTo(u as number, 9);
    expect(p.unknown).toBe(unknown);
  });
  it("finds f from u and v", () => {
    const p = lensFamily.match("A convex lens forms a real image at v = 60 cm of an object u = 20 cm away. Find the focal length.") as ParsedProblem;
    expect(p.unknown).toBe("f");
    expect(p.topic).toBe("convex_lens");
  });
  it("finds u from f and v", () => {
    const p = lensFamily.match("A convex lens of focal length 10 cm forms an image at v = 40 cm. Find the object distance.") as ParsedProblem;
    expect(p.unknown).toBe("u");
  });
  it("a lens problem is not read by the mirror family and the reverse", () => {
    expect(mirrorFamily.match("A convex lens has focal length 10 cm. An object is 30 cm away.")).toBeNull();
    expect(lensFamily.match("A concave mirror has focal length 10 cm. An object is 30 cm away.")).toBeNull();
  });
  it("a radius of curvature is not used for a lens", () => {
    const p = lensFamily.match("A convex lens with radius of curvature 20 cm and an object 30 cm away");
    expect(p === null || p.missing.some((m) => m.key === "f")).toBe(true);
  });
  it("asks for a missing value", () => {
    const p = lensFamily.match("A convex lens has focal length 10 cm.") as ParsedProblem;
    expect(p.missing.map((m) => m.key)).toEqual(["u"]);
  });
});

describe("readBack", () => {
  it("names the device and the numbers as typed", () => {
    const p = mirrorFamily.match("concave mirror f = 10 cm, u = 30 cm") as ParsedProblem;
    const s = mirrorFamily.readBack(p);
    expect(s.key).toBe("optics.readback.mirror_conv.fu");
    expect(s.params).toEqual({ f: "10 cm", u: "30 cm" });
  });
  it("uses the lens variant for a diverging lens", () => {
    const p = lensFamily.match("concave lens f = 10 cm, u = 30 cm") as ParsedProblem;
    expect(lensFamily.readBack(p).key).toBe("optics.readback.lens_div.fu");
  });
  it("reverse problems read back u and v", () => {
    const p = mirrorFamily.match("An object is 30 cm from a concave mirror and a real image forms at v = 15 cm.") as ParsedProblem;
    expect(mirrorFamily.readBack(p).key).toBe("optics.readback.mirror_conv.uv");
  });
  it("partial problems read back what is known", () => {
    const p = mirrorFamily.match("A concave mirror has a focal length of 15 cm.") as ParsedProblem;
    expect(mirrorFamily.readBack(p).key).toBe("optics.readback.mirror_conv.f");
  });
});

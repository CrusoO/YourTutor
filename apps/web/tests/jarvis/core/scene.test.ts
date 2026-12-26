import { describe, expect, it } from "vitest";
import { copy } from "@/lib/jarvis/copy";
import { buildSceneLesson, sceneProblem } from "@/lib/jarvis/scene/family";
import { SCENES, sceneById } from "@/lib/jarvis/scene/library";
import { cueMap, renderScene, scenePartSay, wrap } from "@/lib/jarvis/scene/render";
import { weakest, type ProcessScene, type Scene } from "@/lib/jarvis/scene/types";
import { validateScene } from "@/lib/jarvis/scene/validate";
import { isAskable } from "@/lib/jarvis/parts";
import { TOPICS } from "@/lib/jarvis/ui/curriculum";
import type { FigureSpec, Shape } from "@/lib/jarvis/types";

const spec = (id: string): FigureSpec => ({ id: "scene", params: {}, data: { sceneId: id } });
const FS: Record<string, number> = { nodeText: 13, caption: 12, title: 17 };

type Box = { x: number; y: number; w: number; h: number };
function textBox(s: Extract<Shape, { t: "text" }>): Box {
  const txt = copy(s.text);
  const fs = FS[s.style] ?? 13;
  const w = txt.length * fs * 0.56;
  const x = s.anchor === "start" ? s.x : s.anchor === "end" ? s.x - w : s.x - w / 2;
  return { x, y: s.y - fs, w, h: fs * 1.25 };
}
const overlap = (a: Box, b: Box, pad = 0) => a.x < b.x + b.w - pad && b.x < a.x + a.w - pad && a.y < b.y + b.h - pad && b.y < a.y + a.h - pad;

describe("the scene library", () => {
  it("has the first authored scenes across subjects and concept types", () => {
    expect(SCENES.length).toBeGreaterThanOrEqual(8);
    expect(new Set(SCENES.map((s) => s.concept))).toEqual(new Set(["process", "comparison", "timeline", "object3d"])); // the flat "structure" kind is for model-written scenes now: every object we know is drawn in 3D
    expect(new Set(SCENES.map((s) => s.subject)).size).toBeGreaterThanOrEqual(5);
  });

  it.each(SCENES.map((s) => [s.id, s] as [string, Scene]))("%s passes the checker", (_id, s) => {
    expect(validateScene(s)).toEqual({ ok: true, errors: [] });
  });

  it("is never marked reviewed or computed until a subject reviewer approves it", () => {
    for (const s of SCENES) expect(s.provenance, s.id).toBe("unreviewed");
  });

  it("is reachable from a topic, and every explainer topic points at a real scene", () => {
    for (const t of TOPICS.filter((x) => x.scene)) expect(sceneById(t.scene as string), t.id).toBeDefined();
    for (const s of SCENES) expect(TOPICS.some((t) => t.scene === s.id), s.id).toBe(true);
  });
});

describe("renderScene", () => {
  it.each(SCENES.map((s) => [s.id] as [string]))("%s: stays inside the picture and has no overlapping boxes or words", (id) => {
    const v = renderScene(spec(id));
    const rects = v.shapes.filter((s): s is Extract<Shape, { t: "rect" }> => s.t === "rect");
    for (const r of rects) {
      expect(r.x, r.id).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w, r.id).toBeLessThanOrEqual(v.viewBox.w);
      expect(r.y + r.h, r.id).toBeLessThanOrEqual(v.viewBox.h);
    }
    // boxes of different nodes never overlap (the container of a structure holds its parts on purpose)
    const flat = rects.filter((r) => !r.id.startsWith("n:container:"));
    for (let i = 0; i < flat.length; i++)
      for (let j = i + 1; j < flat.length; j++) expect(overlap(flat[i], flat[j]), `${flat[i].id} / ${flat[j].id}`).toBe(false);
    // words never overlap each other, and every word stays inside the picture
    const texts = v.shapes.filter((s): s is Extract<Shape, { t: "text" }> => s.t === "text");
    const boxes = texts.map((t) => ({ id: t.id, b: textBox(t) }));
    for (const { id: tid, b } of boxes) {
      expect(b.x, tid).toBeGreaterThanOrEqual(-2);
      expect(b.x + b.w, tid).toBeLessThanOrEqual(v.viewBox.w + 2);
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i].b, boxes[j].b, 1), `${boxes[i].id} / ${boxes[j].id}`).toBe(false);
  });

  it.each(SCENES.map((s) => [s.id] as [string]))("%s: words fit inside the box they sit in", (id) => {
    const v = renderScene(spec(id));
    const rects = v.shapes.filter((s): s is Extract<Shape, { t: "rect" }> => s.t === "rect");
    for (const t of v.shapes.filter((s): s is Extract<Shape, { t: "text" }> => s.t === "text" && s.anchor === "middle" && s.id.startsWith("n:"))) {
      const node = t.id.split(":")[1];
      const home = rects.find((r) => r.id.startsWith(`n:${node}:`) && t.x >= r.x && t.x <= r.x + r.w && t.y >= r.y && t.y <= r.y + r.h);
      if (!home) continue; // timeline words sit beside the line, not in a box
      const b = textBox(t);
      expect(b.x, t.id).toBeGreaterThanOrEqual(home.x);
      expect(b.x + b.w, t.id).toBeLessThanOrEqual(home.x + home.w);
    }
  });

  it.each(SCENES.map((s) => [s.id, s] as [string, Scene]))("%s: every beat draws something and every drawn part has a beat", (_id, s) => {
    const v = renderScene(spec(s.id));
    const cues = new Set(s.beats.map((_, i) => `b${i}`));
    for (const sh of v.shapes) if (sh.cue) expect(cues.has(sh.cue), sh.id).toBe(true);
    for (const c of cues) {
      // a 3D beat may only act on parts that are already shown (a recap that makes the heart beat); the flat fallback has nothing new to draw for it
      const beat = s.beats[Number(c.slice(1))];
      if (s.concept === "object3d" && beat.reveals.length === 0 && (beat.acts?.length ?? 0) > 0) continue;
      expect(v.shapes.some((sh) => sh.cue === c), c).toBe(true);
    }
    expect(Object.keys(cueMap(s)).length).toBeGreaterThan(0);
  });

  it.each(SCENES.map((s) => [s.id, s] as [string, Scene]))("%s: tapping a part answers, and the answer is real text", (_id, s) => {
    const v = renderScene(spec(s.id));
    const askable = v.shapes.filter((sh) => isAskable(spec(s.id), sh.id));
    expect(askable.length).toBeGreaterThan(1);
    for (const sh of askable) {
      const say = scenePartSay(spec(s.id), sh.id);
      expect(say).not.toBeNull();
      expect(copy(say!), sh.id).not.toBe(say!.key);
    }
  });

  it("wraps text at spaces and never returns more lines than allowed", () => {
    expect(wrap("Turns blue litmus red", 12, 2)).toEqual(["Turns blue", "litmus red"]);
    expect(wrap("one two three four five six seven", 8, 2).length).toBeLessThanOrEqual(2);
    expect(wrap("short", 20)).toEqual(["short"]);
  });
});

describe("buildSceneLesson", () => {
  it.each(SCENES.map((s) => [s.id, s] as [string, Scene]))("%s plays as reveal beats then a recap, with no numbers to solve", (_id, s) => {
    const lesson = buildSceneLesson(sceneProblem(s.id));
    expect(lesson.family).toBe("scene");
    expect(lesson.figure).toEqual({ id: "scene", params: {}, data: { sceneId: s.id } });
    const reveal = lesson.steps[0];
    expect(reveal.kind).toBe("reveal");
    if (reveal.kind === "reveal") expect(reveal.beats.map((b) => b.cues[0])).toEqual(s.beats.map((_, i) => `b${i}`));
    expect(lesson.steps[1].kind).toBe("recap");
    expect(lesson.solution.answers).toEqual([]);
    expect(lesson.solution.note).toBeDefined();
    expect(copy(lesson.solution.note!)).not.toMatch(/not checked it yet|Written by our team/);
  });

  it("throws for a scene that does not exist", () => {
    expect(() => buildSceneLesson(sceneProblem("nope"))).toThrow();
  });
});

describe("validateScene refuses bad scenes", () => {
  const base = SCENES.find((s) => s.id === "photosynthesis") as ProcessScene;
  const clone = (): ProcessScene => JSON.parse(JSON.stringify(base));

  it("refuses duplicate ids, unknown or repeated reveals, and nodes that never appear", () => {
    const dup = clone();
    dup.stages[1].id = dup.stages[0].id;
    expect(validateScene(dup).errors.join(" ")).toMatch(/unique/);

    const unknown = clone();
    unknown.beats[0].reveals = ["ghost"];
    expect(validateScene(unknown).errors.join(" ")).toMatch(/unknown node "ghost"/);

    const twice = clone();
    twice.beats[1].reveals = [twice.stages[0].id];
    const e = validateScene(twice).errors.join(" ");
    expect(e).toMatch(/revealed twice/);
    expect(e).toMatch(/never revealed/);
  });

  it("refuses a cycle of two stages and an empty beat", () => {
    const cyc = clone();
    cyc.loop = true;
    cyc.stages = cyc.stages.slice(0, 2);
    cyc.beats = cyc.beats.slice(0, 2);
    expect(validateScene(cyc).errors.join(" ")).toMatch(/cycle needs at least 3/);
    const empty = clone();
    empty.beats[0].reveals = [];
    expect(validateScene(empty).errors.join(" ")).toMatch(/reveals nothing/);
  });

  it("refuses text with no words behind its key", () => {
    const bad = clone();
    bad.title = { key: "scene.missing.key" };
    expect(validateScene(bad).errors.join(" ")).toMatch(/has no text/);
  });
});

describe("trust", () => {
  it("a scene is only as trusted as its weakest claim", () => {
    expect(weakest(["computed", "reviewed"])).toBe("reviewed");
    expect(weakest(["reviewed", "unreviewed", "computed"])).toBe("unreviewed");
    expect(weakest(["computed", "model"])).toBe("model");
    expect(weakest([])).toBe("model");
  });
});

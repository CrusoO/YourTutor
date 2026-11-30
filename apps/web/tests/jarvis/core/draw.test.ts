import { afterEach, describe, expect, it, vi } from "vitest";
import { copy } from "@/lib/jarvis/copy";
import { fromBody } from "@/lib/jarvis/draw";
import { SAMPLE_WIRE, fakeDraw } from "@/lib/jarvis/drawFake";
import { buildSceneLesson, sceneProblem } from "@/lib/jarvis/scene/family";
import { sceneById } from "@/lib/jarvis/scene/library";
import { renderScene } from "@/lib/jarvis/scene/render";
import { dynamicCopy } from "@/lib/jarvis/scene/author";
import { sceneFromWire } from "@/lib/jarvis/scene/wire";

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const wire = () => clone(SAMPLE_WIRE.scene);

afterEach(() => vi.unstubAllEnvs());

describe("sceneFromWire: a scene a model drew is checked again on the device", () => {
  it("accepts a good process scene, marks it model-written, and it draws and plays like any scene", () => {
    const s = sceneFromWire(wire());
    expect(s).not.toBeNull();
    expect(s!.provenance).toBe("model");
    expect(sceneById(s!.id)).toBe(s);
    expect(copy(s!.title)).toBe("How rain forms");
    const view = renderScene({ id: "scene", params: {}, data: { sceneId: s!.id } });
    expect(view.shapes.length).toBeGreaterThan(5);
    const lesson = buildSceneLesson(sceneProblem(s!.id));
    expect(lesson.steps[0].kind).toBe("reveal");
    expect(copy(lesson.solution.note!)).toMatch(/Brownie's AI wrote this/);
  });

  it.each([
    ["structure", { concept: "structure", container: "Flower", parts: [{ id: "p1", label: "Petal", meaning: "Attracts insects." }, { id: "p2", label: "Stamen", meaning: "Makes pollen." }], beats: [{ say: "A flower.", reveals: ["container"] }, { say: "Petals.", reveals: ["p1"] }, { say: "Stamen.", reveals: ["p2"] }] }],
    ["comparison", { concept: "comparison", left: "Plant", right: "Animal", rows: [{ id: "r1", aspect: "Cell wall", left: "Has one", right: "Does not", meaning: "Plants have a wall." }], beats: [{ say: "They differ.", reveals: ["head", "r1"] }] }],
    ["timeline", { concept: "timeline", events: [{ id: "e1", when: "Day 1", label: "Sowing", meaning: "Planted." }, { id: "e2", when: "Day 7", label: "Sprout", meaning: "A shoot." }], beats: [{ say: "First.", reveals: ["e1"] }, { say: "Then.", reveals: ["e2"] }] }],
  ])("accepts a %s scene", (_name, body) => {
    const s = sceneFromWire({ title: "A title", ...body });
    expect(s, JSON.stringify(body)).not.toBeNull();
    expect(renderScene({ id: "scene", params: {}, data: { sceneId: s!.id } }).shapes.length).toBeGreaterThan(3);
  });

  it.each([
    ["not an object", () => "text"],
    ["an unknown kind", () => ({ ...wire(), concept: "mindmap" })],
    ["a missing title", () => ({ ...wire(), title: "" })],
    ["a label over the limit", () => { const w = wire(); w.stages[0].label = "x".repeat(27); return w; }],
    ["a beat that reveals nothing", () => { const w = wire(); w.beats[0].reveals = []; return w; }],
    ["a beat that reveals an unknown node", () => { const w = wire(); w.beats[0].reveals = ["ghost"]; return w; }],
    ["a part that is never revealed", () => { const w = wire(); w.beats.pop(); return w; }],
    ["a cycle of two", () => { const w = wire(); w.stages = w.stages.slice(0, 2); w.beats = w.beats.slice(0, 2); return w; }],
    ["a stage with no meaning", () => { const w = wire(); (w.stages[1] as Record<string, unknown>).meaning = ""; return w; }],
    ["beats that are not a list", () => ({ ...wire(), beats: "nope" })],
  ])("refuses %s", (_name, make) => {
    expect(sceneFromWire(make())).toBeNull();
  });

  it("forgets the words of a refused scene so nothing leaks", () => {
    const before = Object.keys(dynamicCopy).length;
    sceneFromWire({ ...wire(), concept: "mindmap" });
    const w = wire();
    w.beats[0].reveals = ["ghost"];
    sceneFromWire(w);
    expect(Object.keys(dynamicCopy).length).toBe(before);
  });

  it("keeps only a few model-drawn scenes in memory at once", () => {
    const ids = Array.from({ length: 20 }, () => sceneFromWire(wire())!.id);
    expect(sceneById(ids[0])).toBeUndefined();
    expect(sceneById(ids[19])).toBeDefined();
  });
});

describe("fromBody maps the server's answers", () => {
  it("draws a scene, and treats everything else as no drawing with an honest reason", () => {
    expect(fromBody(SAMPLE_WIRE)).toMatchObject({ ok: true });
    expect(fromBody({ kind: "out_of_scope" })).toEqual({ ok: false, reason: "declined" });
    expect(fromBody({ kind: "refused" })).toEqual({ ok: false, reason: "declined" });
    expect(fromBody({ kind: "unavailable", reason: "off" })).toEqual({ ok: false, reason: "disabled" });
    expect(fromBody({ kind: "unavailable", reason: "consent" })).toEqual({ ok: false, reason: "consent" });
    expect(fromBody({ kind: "unavailable", reason: "daily_limit" })).toEqual({ ok: false, reason: "limit" });
    expect(fromBody({ kind: "unavailable", reason: "checks" })).toEqual({ ok: false, reason: "error" });
    expect(fromBody({ kind: "distress" })).toEqual({ ok: false, reason: "error" });
    expect(fromBody({ kind: "scene", scene: { concept: "process" } })).toEqual({ ok: false, reason: "error" });
    expect(fromBody(null)).toEqual({ ok: false, reason: "error" });
  });

  it("the test double records questions and never touches the network", async () => {
    const draw = fakeDraw();
    expect((await draw("how does rain form")).ok).toBe(true);
    expect(draw.calls).toEqual(["how does rain form"]);
  });
});

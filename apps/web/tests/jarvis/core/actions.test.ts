import { describe, expect, it } from "vitest";
import { demoObjectWire } from "@/lib/jarvis/demo-shapes";
import { sceneFromWire } from "@/lib/jarvis/scene/wire";

type Wire = { scene: { beats: Array<{ say: string; reveals: string[]; acts?: unknown[] }>; [k: string]: unknown } };
const heart = (): Wire => structuredClone(demoObjectWire("how does the heart work")) as Wire;

describe("what a 3D object does while it is explained", () => {
  it("the demo explanations carry actions and longer, more detailed narration", () => {
    for (const q of ["heart", "lungs", "rocket", "tooth", "blood vessel"]) {
      const w = demoObjectWire(`how does a ${q} work`) as Wire;
      const withActs = w.scene.beats.filter((b) => (b.acts?.length ?? 0) > 0);
      expect(withActs.length, q).toBeGreaterThanOrEqual(2);
      const words = w.scene.beats.map((b) => b.say.split(/\s+/).length);
      expect(Math.max(...words), q).toBeGreaterThan(25); // a few sentences, not a caption
    }
  });

  it("a beat that only carries an action (reveals nothing new) is allowed", () => {
    const w = heart();
    expect(w.scene.beats.some((b) => b.reveals.length === 0)).toBe(true);
    expect(sceneFromWire(w.scene)).not.toBeNull();
  });

  it("refuses a flow through a part that does not exist", () => {
    const w = heart();
    w.scene.beats[1].acts = [{ kind: "flow", via: ["right-atrium", "wing"] }];
    expect(sceneFromWire(w.scene)).toBeNull();
  });

  it("refuses a flow with fewer than two parts, or a pulse with no part", () => {
    const a = heart();
    a.scene.beats[1].acts = [{ kind: "flow", via: ["aorta"] }];
    expect(sceneFromWire(a.scene)).toBeNull();
    const b = heart();
    b.scene.beats[1].acts = [{ kind: "pulse" }];
    expect(sceneFromWire(b.scene)).toBeNull();
  });

  it("refuses an action kind, speed or colour that is not in the closed lists", () => {
    for (const bad of [{ kind: "explode", part: "aorta" }, { kind: "pulse", part: "aorta", speed: "warp" }, { kind: "glow", part: "aorta", tone: "#ff0000" }]) {
      const w = heart();
      w.scene.beats[0].acts = [bad];
      expect(sceneFromWire(w.scene), JSON.stringify(bad)).toBeNull();
    }
  });

  it("allows at most three actions in one beat", () => {
    const w = heart();
    w.scene.beats[0].acts = [1, 2, 3, 4].map(() => ({ kind: "glow", part: "aorta" }));
    expect(sceneFromWire(w.scene)).toBeNull();
  });

  it("actions are only for 3D objects: a flat scene that carries them is refused", () => {
    const flat = {
      concept: "process",
      title: "Two steps",
      stages: [
        { id: "s1", label: "One", meaning: "First step." },
        { id: "s2", label: "Two", meaning: "Second step." },
      ],
      beats: [
        { say: "First.", reveals: ["s1"], acts: [{ kind: "glow", part: "s1" }] },
        { say: "Second.", reveals: ["s2"] },
      ],
    };
    expect(sceneFromWire(flat)).toBeNull();
  });
});

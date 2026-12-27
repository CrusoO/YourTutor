import * as three from "three";
import { describe, expect, it } from "vitest";
import { proceduralById } from "@/lib/jarvis/scene/objects-procedural";
import { ROOT_PARTS, rootLaterals } from "@/lib/jarvis/scene/roots3d";
import { FALLBACK_PALETTE } from "@/lib/jarvis/scene/three-build";

describe("roots, built from the branching kit", () => {
  it("is registered with its parts", () => {
    expect(proceduralById("roots")?.parts).toEqual([...ROOT_PARTS]);
  });
  it("builds every part, tagged, with real geometry", () => {
    const b = proceduralById("roots")!.build(three, FALLBACK_PALETTE);
    expect([...b.parts.keys()].sort()).toEqual([...ROOT_PARTS].sort());
    for (const [id, p] of b.parts) {
      let meshes = 0;
      p.group.traverse((n) => {
        const m = n as three.Mesh;
        if (!m.geometry) return;
        meshes++;
        expect(m.userData.partId).toBe(id);
        const pos = m.geometry.getAttribute("position");
        for (let i = 0; i < pos.count; i++) expect(Number.isFinite(pos.getX(i) + pos.getY(i) + pos.getZ(i))).toBe(true);
      });
      expect(meshes, id).toBeGreaterThan(0);
    }
  });
  it("is deterministic", () => {
    expect(rootLaterals()).toEqual(rootLaterals());
  });
  it("side roots grow downwards and outwards from the main root", () => {
    const all = rootLaterals();
    for (const t of all.filter((b) => b.depth === 0)) expect(t.to[1]).toBeLessThan(t.from[1]);
    // no side root tip rises above where its tree starts (+ a small lean)
    const starts = all.filter((b) => b.depth === 0);
    for (const b of all) expect(b.to[1]).toBeLessThan(Math.max(...starts.map((s) => s.from[1])) + 0.05);
  });
});

describe("roots are dense", () => {
  it("has at least 8 side roots, each branching twice, so at least 56 branches", async () => {
    const { rootLaterals } = await import("@/lib/jarvis/scene/roots3d");
    const l = rootLaterals();
    expect(l.filter((b) => b.depth === 0).length).toBeGreaterThanOrEqual(8);
    expect(l.length).toBeGreaterThanOrEqual(56);
  });
});

describe("roots: label spots", () => {
  it("are far enough apart on the screen's plane that two names cannot overlap", async () => {
    const three = await import("three");
    const { proceduralById } = await import("@/lib/jarvis/scene/objects-procedural");
    const { FALLBACK_PALETTE } = await import("@/lib/jarvis/scene/three-build");
    const b = proceduralById("roots")!.build(three, FALLBACK_PALETTE);
    const a = [...b.parts.values()].map((p) => p.anchor);
    for (let i = 0; i < a.length; i++)
      for (let j = i + 1; j < a.length; j++) {
        const dx = a[i].x - a[j].x, dy = a[i].y - a[j].y;
        expect(Math.hypot(dx * 0.6, dy), `labels ${i} and ${j}`).toBeGreaterThan(0.55);
      }
  });
});

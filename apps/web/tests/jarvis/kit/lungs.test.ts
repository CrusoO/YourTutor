import * as three from "three";
import { describe, expect, it } from "vitest";
import { lungBranches } from "@/lib/jarvis/scene/lungs3d";
import { proceduralById } from "@/lib/jarvis/scene/objects-procedural";
import { FALLBACK_PALETTE } from "@/lib/jarvis/scene/three-build";

describe("lung airways, grown by the kit", () => {
  it("is deterministic and has the same count on each side", () => {
    expect(lungBranches()).toEqual(lungBranches());
    const l = lungBranches();
    expect(l.filter((b) => b.from[0] < 0 && b.depth === 0)).toHaveLength(1);
    expect(l.filter((b) => b.from[0] > 0 && b.depth === 0)).toHaveLength(1);
    expect(l.length).toBe(14);
  });
  it("every branch stays inside its own lung's box and above the diaphragm", () => {
    const b = proceduralById("lungs")!.build(three, FALLBACK_PALETTE);
    for (const side of ["right-lung", "left-lung"]) {
      const box = new three.Box3().setFromObject(b.parts.get(side)!.group).expandByScalar(0.02);
      const sx = side === "right-lung" ? -1 : 1;
      for (const br of lungBranches().filter((x) => Math.sign(x.to[0]) === sx)) expect(box.containsPoint(new three.Vector3(...br.to)), `${side} tip ${br.to}`).toBe(true);
    }
  });
});

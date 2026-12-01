import { describe, expect, it } from "vitest";
import { copy } from "@/lib/jarvis/copy";
import { drawDemo } from "@/lib/jarvis/demo";
import { DEMO_OBJECTS, demoObjectWire } from "@/lib/jarvis/demo-shapes";
import { sceneById } from "@/lib/jarvis/scene/library";
import { sceneFromWire } from "@/lib/jarvis/scene/wire";

describe("demo 3D objects", () => {
  it.each(DEMO_OBJECTS.map((d) => [d.example, d] as const))("%s: the example answer passes the same checks as a model's scene", (_id, d) => {
    const wire = demoObjectWire(`how does a ${d.example === "y-branch" ? "blood vessel" : d.example.replace("-", " ")} work`) as { scene: unknown };
    expect(wire).not.toBeNull();
    const scene = sceneFromWire(wire.scene);
    expect(scene, d.example).not.toBeNull();
    expect(scene!.concept).toBe("object3d");
    expect(scene!.provenance).toBe("model");
    expect(copy(scene!.title)).toBe(d.title);
  });

  it("draws a heart question as a 3D scene and still declines unknown questions", async () => {
    const ok = await drawDemo("how does a heart pump blood");
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(sceneById(ok.sceneId)?.concept).toBe("object3d");
    expect(await drawDemo("why is the sky blue")).toEqual({ ok: false, reason: "declined" });
  });
});

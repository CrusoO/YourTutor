import { afterEach, describe, expect, it, vi } from "vitest";
import { copy } from "@/lib/jarvis/copy";
import { askDemo, DEMO_WIRE, drawDemo } from "@/lib/jarvis/demo";
import { jarvisDemoEnabled, jarvisModelEnabled } from "@/lib/flags";
import { sceneById } from "@/lib/jarvis/scene/library";
import { sceneFromWire } from "@/lib/jarvis/scene/wire";

afterEach(() => vi.unstubAllEnvs());

describe("demo mode", () => {
  it("is off unless switched on exactly, even in development, and it opens the idea-question buttons when on", () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
    vi.stubEnv("NODE_ENV", "development");
    expect(jarvisDemoEnabled()).toBe(false);
    expect(jarvisModelEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DEMO", "1");
    expect(jarvisDemoEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DEMO", "true");
    expect(jarvisDemoEnabled()).toBe(true);
    expect(jarvisModelEnabled()).toBe(true);
    vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "false"); // the master switch still wins
    expect(jarvisDemoEnabled()).toBe(false);
  });

  it("its example passes the same checks as a real model's scene, and is labelled model-written", () => {
    const scene = sceneFromWire(DEMO_WIRE.scene);
    expect(scene).not.toBeNull();
    expect(scene!.provenance).toBe("model");
    expect(copy(scene!.title)).toBe("How a vaccine works");
  });

  it("draws the vaccine question and declines everything else", async () => {
    const ok = await drawDemo("How does a vaccine work?");
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(sceneById(ok.sceneId)).toBeDefined();
    expect(await drawDemo("why is the sky blue")).toEqual({ ok: false, reason: "declined" });
    expect((await askDemo("how do vaccines work")).ok).toBe(true);
    expect(await askDemo("why is the sky blue")).toEqual({ ok: false, reason: "error" });
  });
});

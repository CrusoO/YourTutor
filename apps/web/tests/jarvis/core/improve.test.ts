import { describe, expect, it } from "vitest";
import { improveEvent } from "@/lib/jarvis/improve";
import type { Session } from "@/lib/jarvis/session-types";

const base = (over: Partial<Session> & { family?: string }): Session =>
  ({ phase: "done", lesson: { family: over.family ?? "equation" }, mistakes: [], helped: false, understood: true, ...over }) as unknown as Session;

describe("improveEvent", () => {
  it("is nothing until the lesson has ended, or for no lesson", () => {
    expect(improveEvent(null)).toBeNull();
    expect(improveEvent(base({ phase: "attempt" }))).toBeNull();
  });

  it("has no event for a picture-only scene", () => {
    expect(improveEvent(base({ family: "scene" }))).toBeNull();
  });

  it("carries the kind of problem and two yes/no facts, and nothing else", () => {
    const e = improveEvent(base({}));
    expect(e).toEqual({ family: "equation", helped: false, correct: true, gap: null });
    expect(Object.keys(e!).sort()).toEqual(["correct", "family", "gap", "helped"]);
  });

  it("says helped and not correct when a hint was used", () => {
    expect(improveEvent(base({ helped: true, understood: false, mistakes: ["undo-step"] }))).toEqual({
      family: "equation",
      helped: true,
      correct: false,
      gap: "undo-step",
    });
  });

  it("drops a mistake id that is not a plain id, so words can never slip in", () => {
    expect(improveEvent(base({ understood: false, mistakes: ["I did not get it", "sign-flip"] }))?.gap).toBe("sign-flip");
    expect(improveEvent(base({ understood: false, mistakes: ["has space"] }))?.gap).toBeNull();
  });
});

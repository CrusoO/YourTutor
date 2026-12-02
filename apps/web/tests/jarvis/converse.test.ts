import { describe, expect, it } from "vitest";
import { checkActions, fromBody, type ScreenCtx } from "@/lib/jarvis/converse";

const CTX: ScreenCtx = {
  picture: { id: "heart", label: "The heart" },
  parts: [
    { id: "aorta", label: "Aorta" },
    { id: "valve", label: "Valve" },
  ],
  tapped: "valve",
  stage: "picture",
  step: null,
  knownScenes: [
    { id: "heart", label: "The heart" },
    { id: "lungs", label: "The lungs" },
  ],
  buttons: [
    { id: "replay", label: "Watch again" },
    { id: "another", label: "Ask another" },
  ],
  stages: ["picture", "board"],
  spinning: true,
  labels: true,
  zoom: 1,
  canDraw: true,
};

describe("checkActions", () => {
  it("keeps only actions that are valid for this screen", () => {
    const out = checkActions(
      [
        { t: "focus_part", id: "kidney" },
        { t: "focus_part", id: "aorta" },
        { t: "open_scene", id: "volcano" },
        { t: "open_scene", id: "lungs" },
        { t: "stage", mode: "moon" },
        { t: "delete_everything" },
        "nonsense",
      ],
      CTX,
    );
    expect(out).toEqual([
      { t: "focus_part", id: "aorta" },
      { t: "open_scene", id: "lungs" },
    ]);
  });
  it("keeps at most four, and an either-or question needs two choices", () => {
    const many = Array.from({ length: 6 }, () => ({ t: "stage", mode: "board" }));
    expect(checkActions(many, CTX)).toHaveLength(4);
    expect(checkActions([{ t: "ask_back", options: ["only one"] }], CTX)).toEqual([]);
    expect(checkActions([{ t: "ask_back", options: ["a", "b", "c", "d", "e"] }], CTX)).toEqual([{ t: "ask_back", options: ["a", "b", "c", "d"] }]);
  });
  it("keeps a sentence number for pointing only when that sentence exists", () => {
    expect(checkActions([{ t: "focus_part", id: "aorta", at: 1 }], CTX, 3)).toEqual([{ t: "focus_part", id: "aorta", at: 1 }]);
    expect(checkActions([{ t: "focus_part", id: "aorta", at: 3 }], CTX, 3)).toEqual([{ t: "focus_part", id: "aorta" }]);
    expect(checkActions([{ t: "focus_part", id: "aorta", at: "1" }], CTX, 3)).toEqual([{ t: "focus_part", id: "aorta" }]);
    expect(checkActions([{ t: "focus_part", id: "aorta", at: -1 }], CTX, 3)).toEqual([{ t: "focus_part", id: "aorta" }]);
  });
  it("is empty for anything that is not a list", () => {
    expect(checkActions(null, CTX)).toEqual([]);
    expect(checkActions({}, CTX)).toEqual([]);
  });
});

describe("fromBody", () => {
  it("reads a turn and checks its actions against the screen again", () => {
    const r = fromBody(
      {
        kind: "turn",
        intent: "part",
        say: ["The valve keeps blood going one way."],
        actions: [
          { t: "focus_part", id: "valve" },
          { t: "focus_part", id: "ghost" },
        ],
      },
      CTX,
    );
    expect(r).toMatchObject({ ok: true, intent: "part", say: ["The valve keeps blood going one way."], actions: [{ t: "focus_part", id: "valve" }] });
    expect(r.ok && r.label).toMatch(/not check/i); // always labelled as model-written
  });
  it("maps the server's signals to reasons", () => {
    expect(fromBody({ kind: "unavailable", reason: "off" }, CTX)).toEqual({ ok: false, reason: "disabled" });
    expect(fromBody({ kind: "unavailable", reason: "consent" }, CTX)).toEqual({ ok: false, reason: "consent" });
    expect(fromBody({ kind: "unavailable", reason: "daily_limit" }, CTX)).toEqual({ ok: false, reason: "limit" });
    expect(fromBody({ kind: "refused" }, CTX)).toEqual({ ok: false, reason: "declined" });
  });
  it("shows no model text for distress, empty or an unreadable body", () => {
    expect(fromBody({ kind: "distress", say: "x" }, CTX)).toEqual({ ok: false, reason: "error" });
    expect(fromBody({ kind: "turn", say: [] }, CTX)).toEqual({ ok: false, reason: "error" });
    expect(fromBody(null, CTX)).toEqual({ ok: false, reason: "error" });
  });
});

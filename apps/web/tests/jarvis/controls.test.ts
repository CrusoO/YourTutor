import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkActions, type ScreenCtx } from "@/lib/jarvis/converse";
import { screenCommand } from "@/lib/jarvis/ui/commands";
import { applyView, CONTROL_OPS, DEFAULT_VIEW, isControlOp, isViewOp, opToCommand, VIEW_OPS, ZOOM_MAX, ZOOM_MIN } from "@/lib/jarvis/ui/controls";

const fixture = JSON.parse(readFileSync(join(__dirname, "../../../../packages/shared/fixtures/ui_control_ops.json"), "utf-8")) as { ops: string[]; view_ops: string[] };

const CTX: ScreenCtx = {
  picture: { id: "heart3d", label: "The heart" },
  parts: [{ id: "aorta", label: "Aorta" }],
  tapped: null,
  stage: "picture",
  step: null,
  knownScenes: [{ id: "heart3d", label: "The heart" }],
  buttons: [{ id: "replay", label: "Watch again" }],
  stages: ["picture", "board"],
  spinning: true,
  labels: true,
  zoom: 1,
  canDraw: true,
};

describe("the list of things Brownie may do", () => {
  it("is exactly the list the API checks against (one shared fixture)", () => {
    expect([...CONTROL_OPS]).toEqual(fixture.ops);
    expect([...VIEW_OPS]).toEqual(fixture.view_ops);
  });
  it("has a command behind every op, and the picture ops are the ones that need a picture", () => {
    for (const op of CONTROL_OPS) {
      const cmd = opToCommand(op);
      expect(cmd.t).toBeTruthy();
      expect(cmd.t === "view").toBe(isViewOp(op));
    }
    expect(isControlOp("format_disk")).toBe(false);
    expect(isControlOp(42)).toBe(false);
  });
});

describe("the view of the open picture", () => {
  it("stops and starts the turning, and hides and shows the name tags", () => {
    expect(applyView(DEFAULT_VIEW, "spin_off").spin).toBe(false);
    expect(applyView({ ...DEFAULT_VIEW, spin: false }, "spin_on").spin).toBe(true);
    expect(applyView(DEFAULT_VIEW, "labels_off").labels).toBe(false);
    expect(applyView({ ...DEFAULT_VIEW, labels: false }, "labels_on").labels).toBe(true);
  });
  it("zooms in and out in steps and never past the limits, and reset puts everything back", () => {
    let v = DEFAULT_VIEW;
    for (let i = 0; i < 20; i++) v = applyView(v, "zoom_in");
    expect(v.zoom).toBe(ZOOM_MAX);
    for (let i = 0; i < 40; i++) v = applyView(v, "zoom_out");
    expect(v.zoom).toBe(ZOOM_MIN);
    expect(applyView({ ...DEFAULT_VIEW, spin: false, zoom: 2, labels: false, yaw: 90, pitch: 30 }, "reset_view")).toEqual(DEFAULT_VIEW);
  });
});

describe("short requests that work with no AI at all", () => {
  it.each([
    ["stop spinning", { t: "view", op: "spin_off" }],
    ["make it still", { t: "view", op: "spin_off" }],
    ["keep the model steady", { t: "view", op: "spin_off" }],
    ["freeze it", { t: "view", op: "spin_off" }],
    ["please don't rotate", { t: "view", op: "spin_off" }],
    ["start rotating", { t: "view", op: "spin_on" }],
    ["zoom in", { t: "view", op: "zoom_in" }],
    ["can you zoom out please", { t: "view", op: "zoom_out" }],
    ["reset the view", { t: "view", op: "reset_view" }],
    ["hide the labels", { t: "view", op: "labels_off" }],
    ["show the names", { t: "view", op: "labels_on" }],
    ["dark mode", { t: "theme", mode: "dark" }],
    ["switch to light mode", { t: "theme", mode: "light" }],
  ])("reads %s", (text, cmd) => {
    expect(screenCommand(text)).toEqual(cmd);
  });
  it("does not mistake a real question for a command", () => {
    for (const q of ["why does the earth keep spinning", "what is the motion of a pendulum", "how do labels work in chemistry", "make a problem about speed", "is dark matter real"]) {
      expect(screenCommand(q)).toBeNull();
    }
  });
});

describe("what the page accepts from the model", () => {
  it("runs a known op, drops an unknown one, and drops a picture op when no picture is open", () => {
    expect(checkActions([{ t: "do", op: "spin_off" }, { t: "do", op: "format_disk" }], CTX)).toEqual([{ t: "do", op: "spin_off" }]);
    expect(checkActions([{ t: "do", op: "spin_off" }, { t: "do", op: "theme_dark" }], { ...CTX, picture: null })).toEqual([{ t: "do", op: "theme_dark" }]);
  });
  it("presses only a button that is on screen", () => {
    expect(checkActions([{ t: "press", id: "replay" }, { t: "press", id: "delete_account" }], CTX)).toEqual([{ t: "press", id: "replay" }]);
  });
  it("asks only for a stage the screen can show", () => {
    expect(checkActions([{ t: "stage", mode: "video" }, { t: "stage", mode: "board" }], CTX)).toEqual([{ t: "stage", mode: "board" }]);
  });
});

describe("the stage and drawing are only asked for when the screen can do them", () => {
  it("drops a stage that is not on the list the page sent, even when the list is empty", () => {
    expect(checkActions([{ t: "stage", mode: "video" }], CTX)).toEqual([]);
    expect(checkActions([{ t: "stage", mode: "board" }], { ...CTX, stages: [] })).toEqual([]);
  });
  it("drops a draw request when drawing is not available", () => {
    expect(checkActions([{ t: "draw", topic: "a rocket" }], { ...CTX, canDraw: false })).toEqual([]);
    expect(checkActions([{ t: "draw", topic: "a rocket" }], CTX)).toEqual([{ t: "draw", topic: "a rocket" }]);
  });
});

describe("turning and tipping the picture", () => {
  it("turns in steps, tips within limits, and goes back on reset", () => {
    let v = applyView(DEFAULT_VIEW, "turn_right");
    expect(v.yaw).toBe(45);
    v = applyView(applyView(v, "turn_left"), "turn_left");
    expect(v.yaw).toBe(-45);
    for (let i = 0; i < 10; i++) v = applyView(v, "tilt_down");
    expect(v.pitch).toBe(70);
    for (let i = 0; i < 10; i++) v = applyView(v, "tilt_up");
    expect(v.pitch).toBe(-70);
    expect(applyView(v, "reset_view")).toEqual(DEFAULT_VIEW);
  });
});

import type { ScreenCommand } from "./commands";

/**
 * What Brownie may DO on the screen: a closed list. Each name maps to one thing the page already knows how to do; nothing outside the
 * list runs, whatever the model says. The API holds the same list (app/explain/converse.py), and packages/shared/fixtures/ui_control_ops.json
 * is what both sides are tested against, so they cannot drift apart.
 */
export const CONTROL_OPS = [
  "picture_show",
  "picture_hide",
  "words_show",
  "words_hide",
  "progress_show",
  "progress_hide",
  "voice_on",
  "voice_off",
  "slower",
  "normal_speed",
  "stage_picture",
  "stage_board",
  "stage_video",
  "tap_parts",
  "clean_screen",
  "new_chat",
  "theme_dark",
  "theme_light",
  "spin_off",
  "spin_on",
  "zoom_in",
  "zoom_out",
  "reset_view",
  "labels_off",
  "labels_on",
  "turn_left",
  "turn_right",
  "tilt_up",
  "tilt_down",
] as const;
export type ControlOp = (typeof CONTROL_OPS)[number];

/** The ones that change how the open 3D picture looks. They need a picture to be open. */
export const VIEW_OPS = ["spin_off", "spin_on", "zoom_in", "zoom_out", "reset_view", "labels_off", "labels_on", "turn_left", "turn_right", "tilt_up", "tilt_down"] as const;
export type ViewOp = (typeof VIEW_OPS)[number];

export const isControlOp = (x: unknown): x is ControlOp => typeof x === "string" && (CONTROL_OPS as readonly string[]).includes(x);
export const isViewOp = (x: unknown): x is ViewOp => typeof x === "string" && (VIEW_OPS as readonly string[]).includes(x);

/** How the learner (or Brownie, on request) has set the open picture. Back to the default for each new picture. */
export interface ViewState {
  spin: boolean; // it turns slowly by itself
  zoom: number; // 1 is normal
  labels: boolean; // the name tags are shown
  yaw: number; // degrees the learner (or Brownie) has turned it sideways from where it started
  pitch: number; // degrees tipped up or down
}
export const DEFAULT_VIEW: ViewState = { spin: true, zoom: 1, labels: true, yaw: 0, pitch: 0 };
export const TURN_STEP = 45;
export const TILT_STEP = 30;
export const TILT_MAX = 70;
export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 2.5;
const ZOOM_STEP = 1.25;

export function applyView(v: ViewState, op: ViewOp): ViewState {
  switch (op) {
    case "spin_off":
      return { ...v, spin: false };
    case "spin_on":
      return { ...v, spin: true };
    case "zoom_in":
      return { ...v, zoom: Math.min(ZOOM_MAX, Number((v.zoom * ZOOM_STEP).toFixed(3))) };
    case "zoom_out":
      return { ...v, zoom: Math.max(ZOOM_MIN, Number((v.zoom / ZOOM_STEP).toFixed(3))) };
    case "reset_view":
      return DEFAULT_VIEW;
    case "labels_off":
      return { ...v, labels: false };
    case "labels_on":
      return { ...v, labels: true };
    case "turn_left":
      return { ...v, yaw: v.yaw - TURN_STEP };
    case "turn_right":
      return { ...v, yaw: v.yaw + TURN_STEP };
    case "tilt_up":
      return { ...v, pitch: Math.max(-TILT_MAX, v.pitch - TILT_STEP) };
    case "tilt_down":
      return { ...v, pitch: Math.min(TILT_MAX, v.pitch + TILT_STEP) };
  }
}

/** The command behind each op, so a request made in words and the same request typed as a short command do exactly the same thing. */
export function opToCommand(op: ControlOp): ScreenCommand {
  switch (op) {
    case "picture_show":
    case "stage_picture":
      return { t: "picture", show: true };
    case "picture_hide":
      return { t: "picture", show: false };
    case "words_show":
      return { t: "words", show: true };
    case "words_hide":
      return { t: "words", show: false };
    case "progress_show":
      return { t: "learner", show: true };
    case "progress_hide":
      return { t: "learner", show: false };
    case "voice_on":
      return { t: "voice", on: true };
    case "voice_off":
      return { t: "voice", on: false };
    case "slower":
      return { t: "pace", slow: true };
    case "normal_speed":
      return { t: "pace", slow: false };
    case "stage_board":
      return { t: "stage", mode: "board" };
    case "stage_video":
      return { t: "stage", mode: "video" };
    case "tap_parts":
      return { t: "askpic" };
    case "clean_screen":
      return { t: "clean" };
    case "new_chat":
      return { t: "new" };
    case "theme_dark":
      return { t: "theme", mode: "dark" };
    case "theme_light":
      return { t: "theme", mode: "light" };
    default:
      return { t: "view", op };
  }
}

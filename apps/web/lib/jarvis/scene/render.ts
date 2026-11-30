import { copy } from "../copy";
import type { FigureSpec, FigureState, FigureView, Say, Shape } from "../types";
import { sceneById } from "./library";
import type { ComparisonScene, ProcessScene, Scene, StructureScene, TimelineScene } from "./types";

/** A 3D object's flat fallback: the same parts as a labelled diagram, for devices without WebGL and for the first paint. */
export function flatOf(scene: Scene): Exclude<Scene, { concept: "object3d" }> {
  if (scene.concept !== "object3d") return scene;
  return { ...scene, concept: "structure", container: scene.title, parts: scene.parts } as StructureScene;
}

/**
 * The layout engine for scenes. It is a pure function from (scene, state) to shapes, like every figure: the author never gives
 * coordinates. Boxes are sized from their text, text is wrapped, nothing overlaps (tests check it), and each node appears with the
 * beat that reveals it (its shapes carry the cue "b<beat number>").
 */
const W = 420;
const CHAR = 0.56; // average glyph width as a fraction of the font size

const say = (key: string, params?: Record<string, string | number>): Say => (params ? { key, params } : { key });

/** Splits text into at most `maxLines` lines of about `maxChars` characters, breaking at spaces. */
export function wrap(text: string, maxChars: number, maxLines = 2): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur && (cur + " " + w).length > maxChars) {
      lines.push(cur);
      cur = w;
    } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const head = lines.slice(0, maxLines - 1);
    head.push(lines.slice(maxLines - 1).join(" "));
    return head;
  }
  return lines;
}

class Builder {
  shapes: Shape[] = [];
  constructor(readonly cueOf: (nodeId: string) => string | undefined) {}

  box(node: string, name: string, x: number, y: number, w: number, h: number, style: "node" | "nodeAccent" = "node") {
    this.shapes.push({ t: "rect", id: `n:${node}:${name}`, x, y, w, h, rx: 10, style, cue: this.cueOf(node) });
  }

  /** Lines of text centred on (cx, cy). */
  text(node: string, name: string, lines: string[], cx: number, cy: number, style: "title" | "nodeText" | "caption", fs: number, anchor: "start" | "middle" | "end" = "middle", cue?: string | null) {
    const lh = fs * 1.2;
    const y0 = cy - ((lines.length - 1) * lh) / 2 + fs * 0.34;
    lines.forEach((ln, i) => {
      const c = cue === null ? undefined : (cue ?? this.cueOf(node));
      this.shapes.push({ t: "text", id: `n:${node}:${name}${i + 1}`, x: cx, y: y0 + i * lh, text: { key: "scene.raw", params: { text: ln } }, style, anchor, cue: c });
    });
  }

  arrow(node: string, name: string, x1: number, y1: number, x2: number, y2: number) {
    const cue = this.cueOf(node);
    this.shapes.push({ t: "line", id: `n:${node}:${name}`, x1, y1, x2, y2, style: "arrow", cue });
    const a = Math.atan2(y2 - y1, x2 - x1);
    const L = 9;
    const p = (da: number): [number, number] => [x2 - L * Math.cos(a + da), y2 - L * Math.sin(a + da)];
    this.shapes.push({ t: "poly", id: `n:${node}:${name}head`, points: [p(0.5), [x2, y2], p(-0.5)], style: "arrow", cue });
  }
}

/** A tiny pass-through so wrapped lines can be drawn as plain text (the resolver in the canvas copy table). */
export const RAW_KEY = "scene.raw";

function fit(text: string, boxW: number, fs: number, maxLines = 2): string[] {
  return wrap(text, Math.max(6, Math.floor((boxW - 16) / (fs * CHAR))), maxLines);
}

function layoutStructure(s: StructureScene, b: Builder, t: (x: Say) => string): number {
  b.shapes.push({ t: "text", id: "title", x: W / 2, y: 28, text: say(RAW_KEY, { text: t(s.title) }), style: "title", anchor: "middle" });
  const n = s.parts.length;
  const cols = n <= 4 ? 2 : 3;
  const gap = 10;
  const inner = W - 28 - 28; // container inner width
  const pw = (inner - (cols - 1) * gap) / cols;
  const ph = 46;
  const rows = Math.ceil(n / cols);
  const ch = 40 + rows * (ph + gap) + 6;
  b.box("container", "box", 14, 46, W - 28, ch, "nodeAccent");
  b.text("container", "t", [t(s.container)], 30, 66, "caption", 13, "start");
  s.parts.forEach((p, i) => {
    const r = Math.floor(i / cols);
    const inRow = r === rows - 1 ? n - r * cols : cols;
    const c = i - r * cols;
    const rowW = inRow * pw + (inRow - 1) * gap;
    const x = 28 + (inner - rowW) / 2 + c * (pw + gap);
    const y = 46 + 40 + r * (ph + gap);
    b.box(p.id, "box", x, y, pw, ph);
    b.text(p.id, "t", fit(t(p.label), pw, 14), x + pw / 2, y + ph / 2, "nodeText", 14);
  });
  return 46 + ch + 16;
}

function clip(w: number, h: number, ux: number, uy: number): number {
  const tx = Math.abs(ux) > 1e-6 ? w / 2 / Math.abs(ux) : Infinity;
  const ty = Math.abs(uy) > 1e-6 ? h / 2 / Math.abs(uy) : Infinity;
  return Math.min(tx, ty) + 4;
}

function layoutProcess(s: ProcessScene, b: Builder, t: (x: Say) => string): number {
  b.shapes.push({ t: "text", id: "title", x: W / 2, y: 28, text: say(RAW_KEY, { text: t(s.title) }), style: "title", anchor: "middle" });
  const n = s.stages.length;
  if (!s.loop) {
    const bw = 320;
    const bh = 42;
    const gap = 24;
    const x = (W - bw) / 2;
    s.stages.forEach((p, i) => {
      const y = 52 + i * (bh + gap);
      b.box(p.id, "box", x, y, bw, bh, i === 0 ? "nodeAccent" : "node");
      b.text(p.id, "t", fit(t(p.label), bw, 15, 1), W / 2, y + bh / 2, "nodeText", 15);
      if (i > 0) b.arrow(p.id, "in", W / 2, y - gap + 3, W / 2, y - 3);
    });
    return 52 + n * bh + (n - 1) * gap + 22;
  }
  const bw = 150;
  const bh = 42;
  const cx = W / 2;
  const cy = 176;
  const rx = 122;
  const ry = 100;
  const centers = s.stages.map((_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
  });
  s.stages.forEach((p, i) => {
    const c = centers[i];
    b.box(p.id, "box", c.x - bw / 2, c.y - bh / 2, bw, bh, i === 0 ? "nodeAccent" : "node");
    b.text(p.id, "t", fit(t(p.label), bw, 14, 2), c.x, c.y, "nodeText", 14);
  });
  s.stages.forEach((p, i) => {
    const j = (i + 1) % n;
    const a = centers[i];
    const c = centers[j];
    const dx = c.x - a.x;
    const dy = c.y - a.y;
    const len = Math.hypot(dx, dy);
    const ux = dx / len;
    const uy = dy / len;
    const k1 = clip(bw, bh, ux, uy);
    const k2 = clip(bw, bh, -ux, -uy);
    // an arrow shows where the next stage comes from: it appears with the stage it points at (the first stage's arrow closes the loop at the end)
    const owner = j === 0 ? s.stages[n - 1].id : s.stages[j].id;
    b.arrow(owner, `to${j}`, a.x + ux * k1, a.y + uy * k1, c.x - ux * k2, c.y - uy * k2);
  });
  return cy + ry + bh / 2 + 18;
}

function layoutComparison(s: ComparisonScene, b: Builder, t: (x: Say) => string): number {
  b.shapes.push({ t: "text", id: "title", x: W / 2, y: 28, text: say(RAW_KEY, { text: t(s.title) }), style: "title", anchor: "middle" });
  const x0 = 12;
  const aw = 92;
  const gap = 6;
  const cw = (W - x0 * 2 - aw - gap * 2) / 2;
  const xl = x0 + aw + gap;
  const xr = xl + cw + gap;
  b.box("head", "l", xl, 44, cw, 34, "nodeAccent");
  b.box("head", "r", xr, 44, cw, 34, "nodeAccent");
  b.text("head", "tl", [t(s.left)], xl + cw / 2, 61, "nodeText", 15);
  b.text("head", "tr", [t(s.right)], xr + cw / 2, 61, "nodeText", 15);
  const rh = 46;
  s.rows.forEach((r, i) => {
    const y = 86 + i * (rh + gap);
    b.box(r.id, "a", x0, y, aw, rh);
    b.text(r.id, "ta", fit(t(r.aspect), aw, 12, 2), x0 + aw / 2, y + rh / 2, "caption", 12);
    b.box(r.id, "l", xl, y, cw, rh);
    b.text(r.id, "tl", fit(t(r.left), cw, 13, 2), xl + cw / 2, y + rh / 2, "nodeText", 13);
    b.box(r.id, "r", xr, y, cw, rh);
    b.text(r.id, "tr", fit(t(r.right), cw, 13, 2), xr + cw / 2, y + rh / 2, "nodeText", 13);
  });
  return 86 + s.rows.length * (rh + gap) + 8;
}

function layoutTimeline(s: TimelineScene, b: Builder, t: (x: Say) => string): number {
  b.shapes.push({ t: "text", id: "title", x: W / 2, y: 28, text: say(RAW_KEY, { text: t(s.title) }), style: "title", anchor: "middle" });
  const n = s.events.length;
  const axisY = 150;
  b.shapes.push({ t: "line", id: "axis", x1: 20, y1: axisY, x2: W - 20, y2: axisY, style: "axis" });
  const x0 = 56;
  const x1 = W - 56;
  s.events.forEach((e, i) => {
    const x = n === 1 ? W / 2 : x0 + (i * (x1 - x0)) / (n - 1);
    const up = i % 2 === 0;
    const width = Math.min(150, (x1 - x0) / Math.max(1, n - 1) * 2 - 8);
    b.shapes.push({ t: "circle", id: `n:${e.id}:dot`, cx: x, cy: axisY, r: 6, style: "point", cue: b.cueOf(e.id) });
    b.shapes.push({ t: "line", id: `n:${e.id}:leader`, x1: x, y1: axisY + (up ? -7 : 7), x2: x, y2: axisY + (up ? -24 : 24), style: "guide", cue: b.cueOf(e.id) });
    const lines = fit(t(e.label), width, 13, 2);
    if (up) {
      b.text(e.id, "w", [t(e.when)], x, axisY - 36, "nodeText", 15);
      b.text(e.id, "t", lines, x, axisY - 36 - 20 - (lines.length - 1) * 8, "caption", 13);
    } else {
      b.text(e.id, "w", [t(e.when)], x, axisY + 36, "nodeText", 15);
      b.text(e.id, "t", lines, x, axisY + 36 + 22 + (lines.length - 1) * 8, "caption", 13);
    }
  });
  return 252;
}

/** Which beat reveals which node, as the cue name its shapes carry. */
export function cueMap(s: Scene): Record<string, string> {
  const m: Record<string, string> = {};
  s.beats.forEach((beat, i) => beat.reveals.forEach((id) => (m[id] = `b${i}`)));
  return m;
}

export function renderScene(spec: FigureSpec, _state?: FigureState): FigureView {
  const id = String(spec.data?.sceneId ?? "");
  const scene = sceneById(id);
  if (!scene) throw new Error(`unknown scene ${id}`);
  const cues = cueMap(scene);
  const b = new Builder((node) => cues[node]);
  const t = (x: Say) => copy(x);
  let h: number;
  const drawn = flatOf(scene);
  switch (drawn.concept) {
    case "structure":
      h = layoutStructure(drawn, b, t);
      break;
    case "process":
      h = layoutProcess(drawn, b, t);
      break;
    case "comparison":
      h = layoutComparison(drawn, b, t);
      break;
    case "timeline":
      h = layoutTimeline(drawn, b, t);
      break;
  }
  return {
    viewBox: { w: W, h },
    alt: say("ui.scene.alt", { title: t(scene.title) }),
    shapes: b.shapes,
    zones: [],
    readouts: [],
    predicates: {},
  };
}

/** What Brownie says when the learner taps a part of a scene. */
export function scenePartSay(spec: FigureSpec, shapeId: string): Say | null {
  const scene = sceneById(String(spec.data?.sceneId ?? ""));
  const m = /^n:([^:]+):/.exec(shapeId);
  if (!scene || !m) return null;
  const id = m[1];
  switch (scene.concept) {
    case "structure":
      return id === "container" ? say("ui.scene.part.container", { name: copy(scene.container) }) : (scene.parts.find((p) => p.id === id)?.meaning ?? null);
    case "process":
      return scene.stages.find((p) => p.id === id)?.meaning ?? null;
    case "comparison":
      return id === "head" ? null : (scene.rows.find((r) => r.id === id)?.meaning ?? null);
    case "timeline":
      return scene.events.find((e) => e.id === id)?.meaning ?? null;
    case "object3d":
      return id === "container" ? say("ui.scene.part.container", { name: copy(scene.title) }) : (scene.parts.find((p) => p.id === id)?.meaning ?? null);
  }
}

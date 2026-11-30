import { scenePartSay } from "./scene/render";
import type { FigureSpec, Say } from "./types";

/**
 * Tap-to-ask on the picture: which words Brownie says when the learner taps a part of a figure.
 * Everything here is fixed text from the copy tables, chosen on the device; nothing is sent anywhere.
 */

const say = (key: string, params?: Record<string, string | number>): Say => (params ? { key, params } : { key });

/** Returns what to say for a tapped shape, or null when that shape is just decoration (a guide line, a band). */
export function partSay(spec: FigureSpec, shapeId: string): Say | null {
  if (spec.id === "mirror" || spec.id === "lens") return opticsPart(spec, shapeId);
  if (spec.id === "relation") return relationPart(shapeId);
  if (spec.id === "scene") return scenePartSay(spec, shapeId);
  return null;
}

/** True when a tap on this shape would get an answer. */
export function isAskable(spec: FigureSpec, shapeId: string): boolean {
  return partSay(spec, shapeId) !== null;
}

function opticsPart(spec: FigureSpec, id: string): Say | null {
  const kind = String(spec.data?.kind ?? (spec.id === "lens" ? "convex" : "concave"));
  const n = id.replace(/^(pt|lbl)_/, "");
  if (id === "axis") return say("ui.part.axis");
  if (id === "mirror") return say(`ui.part.mirror.${kind === "convex" ? "convex" : "concave"}`);
  if (id === "lens") return say(`ui.part.lens.${kind === "concave" ? "concave" : "convex"}`);
  if (id === "object") return say("ui.part.object");
  if (id === "image") return say("ui.part.image");
  if (n === "P") return say("ui.part.pole");
  if (n === "O") return say("ui.part.centre");
  if (n === "C") return say("ui.part.c");
  if (n === "F" || n === "F1" || n === "F2") return say("ui.part.focus");
  if (n === "2F1" || n === "2F2") return say("ui.part.twof");
  if (id === "ray1_in" || id === "ray1_out") return say("ui.part.ray1");
  if (id === "ray3_in" || id === "ray3_out") return say("ui.part.ray3");
  if (id === "back1" || id === "back3") return say("ui.part.back");
  return null;
}

function relationPart(id: string): Say | null {
  const m = /^(?:bar|lab|track)-(.+)$/.exec(id);
  if (m) return say("ui.part.bar", { sym: m[1] });
  if (id === "handle") return say("ui.part.handle");
  return null;
}

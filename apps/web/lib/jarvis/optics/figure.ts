import type { FigureSpec, FigureState, FigureView, Readout, Say, Shape, Zone } from "../types";
import { FOCUS_TOL, fmtNum, imageFor, isConverging, variantOf, type Device, type Variant } from "./math";

/** Layout in the 420 x 240 view box. The focal distance is always FPX pixels, so the drawing fits for any f. */
export const VIEW_W = 420;
export const VIEW_H = 240;
export const AX = 130; // y of the axis
export const OBJ_H = 22; // drawn height of the object (not to scale vertically)
export const FPX = 50; // pixels from the pole / centre to F
export const MIRROR_POLE_CONCAVE = 90;
export const MIRROR_POLE_CONVEX = 170;
export const LENS_X = 210;
export const LENS_TOP = 78; // y of the lens tips
export const LENS_BOTTOM = 182;
export const LENS_HALF = 10; // the widest the drawn lens is on either side of its centre line
export const LENS_CLEAR = 12; // zone boxes and labels keep this far from the lens centre line (zones then sit 2 px further in)
export const MAX_IMAGE_H = 112;
export const DRAG_MIN_CONV = 0.4;
export const DRAG_MIN_DIV = 0.1;
export const DRAG_MAX = 3.6;
export const CLOSE_SIZE = 0.75; // "almost as big as the object"
export const TINY_SIZE = 0.3;

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

function say(key: string, params?: Record<string, string | number>): Say {
  return params ? { key, params } : { key };
}

/** The point at x = toX along a ray from (x, y) with direction (dx, dy), cut short where it would leave the picture. */
export function rayEnd(x: number, y: number, dx: number, dy: number, toX: number): [number, number] {
  const t = (toX - x) / dx;
  const ey = y + dy * t;
  if (ey >= 2 && ey <= VIEW_H - 2) return [toX, ey];
  const edge = ey < 2 ? 2 : VIEW_H - 2;
  const ty = (edge - y) / dy;
  return [x + dx * ty, edge];
}

export function dragMinFor(converging: boolean): number {
  return converging ? DRAG_MIN_CONV : DRAG_MIN_DIV;
}

/** Named facts the lesson tests. They use the real object distance, not the clamped drawing position. */
export function predicatesFor(f: number, u: number): Record<string, boolean> {
  const img = imageFor(f, u, FOCUS_TOL);
  if (img.none) {
    return { noImage: true, imageReal: false, imageVirtual: false, imageBigger: false, imageSmaller: false, imageRealBigger: false, imageCloseInSize: false, imageTiny: false };
  }
  const a = Math.abs(img.m);
  const bigger = img.size === "bigger";
  return {
    noImage: false,
    imageReal: img.real,
    imageVirtual: !img.real,
    imageBigger: bigger,
    imageSmaller: img.size === "smaller",
    imageRealBigger: img.real && bigger,
    imageCloseInSize: a >= CLOSE_SIZE,
    imageTiny: a < TINY_SIZE,
  };
}

function zoneSpans(variant: Variant): Array<[string, number, number]> {
  switch (variant) {
    case "mirror_conv": {
      const p = MIRROR_POLE_CONCAVE;
      return [["behind", 6, p], ["PF", p, p + FPX], ["FC", p + FPX, p + 2 * FPX], ["beyond", p + 2 * FPX, 412]];
    }
    case "mirror_div": {
      const p = MIRROR_POLE_CONVEX;
      return [["front", p, 412], ["behindPF", p - FPX, p], ["behindFar", 6, p - FPX]];
    }
    // the boxes next to the lens stop short of its outline, so the lens never draws over a box or its label
    case "lens_conv":
      return [["same", 6, LENS_X - LENS_CLEAR + 2], ["lensF", LENS_X + LENS_CLEAR - 2, LENS_X + FPX], ["F2F", LENS_X + FPX, LENS_X + 2 * FPX], ["beyond2F", LENS_X + 2 * FPX, 412]];
    case "lens_div":
      return [["farSide", LENS_X + LENS_CLEAR - 2, 412], ["nearLens", LENS_X - FPX, LENS_X - LENS_CLEAR + 2], ["beyondF", 6, LENS_X - FPX]];
  }
}

export function renderOptics(device: Device, spec: FigureSpec, state: FigureState): FigureView {
  const kind = String(spec.data?.kind ?? (device === "mirror" ? "concave" : "convex"));
  const conv = isConverging(device, kind);
  const variant = variantOf(device, conv);
  const unit = String(spec.data?.unit ?? "cm");
  const unitScale = Number(spec.data?.unitScale ?? 0.01) || 0.01;
  const hidePoints = spec.data?.hidePoints === 1;
  const fa = Math.abs(state.params.f ?? spec.params.f);
  const f = conv ? fa : -fa;
  const uTrue = state.params.u ?? spec.params.u;
  const lo = spec.drag?.min ?? dragMinFor(conv) * fa;
  const hi = spec.drag?.max ?? DRAG_MAX * fa;
  const u = clamp(uTrue, lo, hi);
  const clamped = Math.abs(u - uTrue) > 1e-12;
  const cues = new Set(state.cues);
  const sc = FPX / fa; // pixels per metre
  const x0 = device === "mirror" ? (conv ? MIRROR_POLE_CONCAVE : MIRROR_POLE_CONVEX) : LENS_X;
  const xo = device === "mirror" ? x0 + sc * u : x0 - sc * u;
  const tipY = AX - OBJ_H;
  const cueFocus = hidePoints ? "focus" : undefined;

  const shapes: Shape[] = [];
  shapes.push({ t: "line", id: "axis", x1: 6, y1: AX, x2: VIEW_W - 6, y2: AX, style: "axis" });

  // the device itself
  if (device === "mirror") {
    const r = 2 * FPX;
    const dy = 48;
    const dxArc = r - Math.sqrt(r * r - dy * dy);
    const d = conv
      ? `M ${x0 + dxArc} ${AX - dy} A ${r} ${r} 0 0 0 ${x0 + dxArc} ${AX + dy}`
      : `M ${x0 - dxArc} ${AX - dy} A ${r} ${r} 0 0 1 ${x0 - dxArc} ${AX + dy}`;
    shapes.push({ t: "path", id: "mirror", d, style: "mirror" });
  } else {
    const d = conv
      ? `M ${x0} 78 Q ${x0 + 16} ${AX} ${x0} 182 Q ${x0 - 16} ${AX} ${x0} 78 Z`
      : `M ${x0 - 10} 78 Q ${x0 + 2} ${AX} ${x0 - 10} 182 L ${x0 + 10} 182 Q ${x0 - 2} ${AX} ${x0 + 10} 78 Z`;
    shapes.push({ t: "path", id: "lens", d, style: "lens" });
  }

  // marked points
  const marks: Array<[string, number, string]> = [];
  if (device === "mirror") {
    marks.push(["P", x0, "optics.pt.P"]);
    const s = conv ? 1 : -1;
    marks.push(["F", x0 + s * FPX, "optics.pt.F"], ["C", x0 + s * 2 * FPX, "optics.pt.C"]);
  } else {
    marks.push(["O", x0, "optics.pt.O"], ["F1", x0 - FPX, "optics.pt.F"], ["F2", x0 + FPX, "optics.pt.F"], ["2F1", x0 - 2 * FPX, "optics.pt.2F"], ["2F2", x0 + 2 * FPX, "optics.pt.2F"]);
  }
  for (const [id, x, key] of marks) {
    const hide = id !== "P" && id !== "O" ? cueFocus : undefined;
    const c = hide ? { cue: hide } : {};
    shapes.push({ t: "circle", id: `pt_${id}`, cx: x, cy: AX, r: 2.8, style: "point", ...c });
    const lx = id === "P" && device === "mirror" ? x + (conv ? 9 : -9) : x; // keep the P mark clear of the mirror line
    // the lens centre mark "O" would sit on the lens outline, so it is written just above the lens tip instead
    const ly = id === "O" && device === "lens" ? LENS_TOP - 6 : AX - 9;
    shapes.push({ t: "text", id: `lbl_${id}`, x: lx, y: ly, text: say(key), style: "label", anchor: "middle", ...c });
  }

  // object
  shapes.push({ t: "object", id: "object", x: xo, y: AX, h: OBJ_H, style: "object", ...(spec.data?.hideObject === 1 ? { cue: "focus" } : {}) });

  // rays: ray 1 arrives parallel to the axis; ray 3 is aimed at the pole (mirror) or the centre (lens)
  const img = imageFor(f, u, FOCUS_TOL);
  const dxo = sc * u; // pixels from the pole / centre to the object
  const farX = 410;
  const dir1: [number, number] = conv ? [FPX, OBJ_H] : [FPX, -OBJ_H];
  shapes.push({ t: "line", id: "ray1_in", x1: xo, y1: tipY, x2: x0, y2: tipY, style: "ray1", cue: "ray1_in" });
  const [e1x, e1y] = rayEnd(x0, tipY, dir1[0], dir1[1], farX);
  shapes.push({ t: "line", id: "ray1_out", x1: x0, y1: tipY, x2: e1x, y2: e1y, style: "ray1", cue: "ray1_out" });
  shapes.push({ t: "line", id: "ray3_in", x1: xo, y1: tipY, x2: x0, y2: AX, style: "ray3", cue: "ray3_in" });
  const [e3x, e3y] = rayEnd(x0, AX, dxo, OBJ_H, farX);
  shapes.push({ t: "line", id: "ray3_out", x1: x0, y1: AX, x2: e3x, y2: e3y, style: "ray3", cue: "ray3_out" });
  if (!img.none && !img.real) {
    const [b1x, b1y] = rayEnd(x0, tipY, -dir1[0], -dir1[1], 2);
    shapes.push({ t: "line", id: "back1", x1: x0, y1: tipY, x2: b1x, y2: b1y, style: "back", cue: "ray1_out", dashed: true });
    if (device === "mirror") {
      const [b3x, b3y] = rayEnd(x0, AX, -dxo, -OBJ_H, 2);
      shapes.push({ t: "line", id: "back3", x1: x0, y1: AX, x2: b3x, y2: b3y, style: "back", cue: "ray3_out", dashed: true });
    }
  }

  // the learner's own guess, drawn only in the confront step of a concave-mirror lesson: a plain outline marked "?" and "your guess".
  // It is deliberately not dashed and not the image style: in this figure dashed lines mean the back-extension of a ray to a virtual image.
  const guess = cues.has("guess_behind") ? "behind" : cues.has("guess_pf") ? "pf" : null;
  if (guess && device === "mirror" && conv) {
    const gx = guess === "behind" ? x0 - 42 : x0 + FPX / 2;
    const cue = `guess_${guess}`;
    shapes.push({ t: "object", id: "guess_obj", x: gx, y: AX, h: OBJ_H, style: "guess", cue, faded: true });
    shapes.push({ t: "text", id: "guess_q", x: gx, y: AX - OBJ_H - 8, text: say("optics.guess.mark"), style: "label", anchor: "middle", cue });
    // beside the mirror the label starts clear of the arc instead of being centred under a guess that sits close to it
    shapes.push({ t: "text", id: "guess_lbl", x: guess === "pf" ? x0 + 14 : gx, y: guess === "pf" ? AX + 42 : AX + 22, text: say("optics.guess.label"), style: "label", anchor: guess === "pf" ? "start" : "middle", cue });
  }

  // image
  let note: Say | undefined;
  if (img.none) {
    if (cues.has("image")) note = say("optics.note.no_image");
  } else {
    const xi = x0 + sc * img.v;
    if (xi >= 4 && xi <= VIEW_W - 6 && Math.abs(img.m) * OBJ_H <= MAX_IMAGE_H) {
      shapes.push({
        t: "object",
        id: "image",
        x: xi,
        y: AX,
        h: img.m * OBJ_H,
        style: img.real ? "image" : "virtualImage",
        cue: "image",
        faded: !img.real,
      });
    } else if (cues.has("image")) {
      note = say("optics.note.offscreen");
    }
  }
  if (!note && clamped) note = say("optics.note.clamped", { n: fmtNum(u / unitScale), unit });

  // the highlighted band (third hint), as a range of object distances
  const bf = state.params.band_from;
  const bt = state.params.band_to;
  if (cues.has("band") && bf !== undefined && bt !== undefined) {
    const xa = device === "mirror" ? x0 + sc * bf : x0 - sc * bf;
    const xb = device === "mirror" ? x0 + sc * bt : x0 - sc * bt;
    const bx = clamp(Math.min(xa, xb), 4, VIEW_W - 4);
    const bw = clamp(Math.max(xa, xb), 4, VIEW_W - 4) - bx;
    shapes.push({ t: "rect", id: "band", x: bx, y: AX - 60, w: bw, h: 120, style: "zone", cue: "band" });
    shapes.push({ t: "text", id: "band_label", x: bx + bw / 2, y: AX + 66, text: say("optics.band.try"), style: "label", anchor: "middle", cue: "band" });
  }

  // zones: tap targets for the prediction
  const zones: Zone[] = zoneSpans(variant).map(([id, a, b]) => ({
    id,
    x: a + 2,
    y: AX + 14,
    w: b - a - 4,
    h: 34,
    label: say(`optics.zone.${id}`),
    short: say(`optics.zone.short.${id}`),
  }));

  // readouts: shown once the lesson reveals the answer
  const readouts: Readout[] = [];
  if (cues.has("readouts")) {
    readouts.push({ label: say("optics.read.u"), value: say("optics.val.dist", { n: fmtNum(uTrue / unitScale), unit }) });
    const t = imageFor(f, uTrue, FOCUS_TOL);
    if (t.none) {
      readouts.push({ label: say("optics.read.v"), value: say("optics.val.none") });
      readouts.push({ label: say("optics.read.m"), value: say("optics.val.dash") });
      readouts.push({ label: say("optics.read.nature"), value: say("optics.nature.none") });
    } else {
      readouts.push({
        label: say("optics.read.v"),
        value: say(`optics.val.v.${device}.${t.real ? "real" : "virtual"}`, { n: fmtNum(Math.abs(t.v) / unitScale), unit }),
      });
      readouts.push({ label: say("optics.read.m"), value: say("optics.val.times", { n: fmtNum(Math.abs(t.m)) }) });
      readouts.push({ label: say("optics.read.nature"), value: say(`optics.nature.${t.real ? "real" : "virtual"}_${t.size}`) });
    }
  }

  const view: FigureView = {
    viewBox: { w: VIEW_W, h: VIEW_H },
    alt: say(`optics.fig.alt.${variant}`),
    shapes,
    zones,
    readouts,
    predicates: predicatesFor(f, uTrue),
  };
  if (note) view.note = note;
  if (spec.drag) view.handle = { x: xo - 18, y: AX - OBJ_H - 26, w: 36, h: OBJ_H + 34 };
  return view;
}

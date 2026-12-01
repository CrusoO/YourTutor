/**
 * Brownie's pixel avatar, drawn as a grid of coloured squares (no picture file, nothing downloaded). Two forms, from the design mock:
 *   "peek": a blocky head with a lighter right side, peeking over the top edge of the composer, with a paw at each side on the edge;
 *   "mini": a small round face with blush, shown beside a message.
 * The face changes with what Brownie is doing (the same ten emotions as before). Everything here is pure, so it is tested.
 */
import type { Emotion } from "./emotion";

export type PxVariant = "peek" | "mini";
/** o outline, w white body, s shade, b blue (eyes and mouth), c blush */
export type PxColor = "o" | "w" | "s" | "b" | "c";
export interface Cell {
  x: number;
  y: number;
  c: PxColor;
}
export interface PixelArt {
  w: number;
  h: number;
  cells: Cell[];
  /** The face only (eyes, mouth, blush), so it can be blinked without moving the head. */
  faceCells: Cell[];
}

export const PX_COLORS: Record<PxColor, string> = { o: "#14171F", w: "#FFFFFF", s: "#D4DAE8", b: "#2D6BFF", c: "#BFD3FF" };

interface Shape {
  w: number;
  h: number;
  top: number[]; // how far each of the first rows is cut in from the sides
  bottom: number[]; // the same for the last rows, last row first
  eyeY: number;
  eyeX: [number, number];
  mouthY: number;
}
const SHAPES: Record<PxVariant, Shape> = {
  peek: { w: 18, h: 14, top: [5, 3, 2, 1], bottom: [], eyeY: 5, eyeX: [4, 12], mouthY: 9 },
  mini: { w: 14, h: 12, top: [3, 1], bottom: [3, 1], eyeY: 4, eyeX: [3, 9], mouthY: 7 },
};

const rect = (x: number, y: number, w: number, h: number): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.push([x + i, y + j]);
  return out;
};

/** The eyes and mouth of one emotion, as cells of the shape. */
function face(sh: Shape, emotion: Emotion): Array<[number, number]> {
  const [xl, xr] = sh.eyeX;
  const y = sh.eyeY;
  const my = sh.mouthY;
  const x0 = Math.floor(sh.w / 2) - 2; // a four-wide mouth, centred
  const eyes2 = [...rect(xl, y, 2, 2), ...rect(xr, y, 2, 2)];
  switch (emotion) {
    case "happy":
      return [[xl, y + 1], [xl + 1, y], [xl + 2, y + 1], [xr - 1, y + 1], [xr, y], [xr + 1, y + 1], [x0, my], [x0 + 1, my + 1], [x0 + 2, my + 1], [x0 + 3, my]];
    case "proud":
      return [[xl, y + 1], [xl + 1, y], [xl + 2, y + 1], [xr - 1, y + 1], [xr, y], [xr + 1, y + 1], ...rect(x0, my, 4, 1), ...rect(x0 + 1, my + 1, 2, 1)];
    case "listening":
      return [...rect(xl, y - 1, 2, 3), ...rect(xr, y - 1, 2, 3), ...rect(x0 + 1, my, 2, 1)];
    case "thinking":
      return [...rect(xl + 1, y - 1, 2, 2), ...rect(xr + 1, y - 1, 2, 2), ...rect(x0 + 1, my, 3, 1)];
    case "speaking":
      return [...eyes2, ...rect(x0 + 1, my, 2, 2)];
    case "surprised":
      return [...rect(xl, y - 1, 2, 3), ...rect(xr, y - 1, 2, 3), ...rect(x0 + 1, my, 2, 2)];
    case "curious":
      return [...rect(xl, y, 2, 2), ...rect(xr, y - 1, 2, 3), ...rect(x0 + 1, my, 3, 1), [x0, my + 1]];
    case "sleepy":
      return [...rect(xl, y + 1, 3, 1), ...rect(xr - 1, y + 1, 3, 1), ...rect(x0 + 1, my, 2, 1)];
    case "oops":
      return [...eyes2, [xl, y - 1], [xl + 1, y - 2], [xr + 1, y - 1], [xr, y - 2], [x0, my + 1], [x0 + 1, my], [x0 + 2, my + 1], [x0 + 3, my]];
    default:
      return [...eyes2, ...rect(x0, my, 4, 1)];
  }
}

/** The whole avatar for a form and an emotion. */
export function pixelAvatar(variant: PxVariant, emotion: Emotion = "neutral"): PixelArt {
  const sh = SHAPES[variant];
  const inset = (y: number): number => {
    if (y < sh.top.length) return sh.top[y]!;
    const fromBottom = sh.h - 1 - y;
    return fromBottom < sh.bottom.length ? sh.bottom[fromBottom]! : 0;
  };
  const inside = (x: number, y: number): boolean => y >= 0 && y < sh.h && x >= inset(y) && x < sh.w - inset(y);
  const cells: Cell[] = [];
  for (let y = 0; y < sh.h; y++)
    for (let x = 0; x < sh.w; x++) {
      if (!inside(x, y)) continue;
      const edge = !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1);
      cells.push({ x, y, c: edge ? "o" : x >= sh.w - 3 ? "s" : "w" });
    }
  const faceCells: Cell[] = [];
  const stamp = (x: number, y: number, c: PxColor) => {
    const i = cells.findIndex((k) => k.x === x && k.y === y);
    if (i < 0 || cells[i]!.c === "o") return; // a face never breaks the outline
    cells[i] = { x, y, c };
    faceCells.push({ x, y, c });
  };
  if (variant === "mini") {
    const by = sh.mouthY - 1;
    for (const x of [1, 2, sh.w - 3, sh.w - 2]) stamp(x, by, "c");
  }
  for (const [x, y] of face(sh, emotion)) stamp(x, y, "b");
  return { w: sh.w, h: sh.h, cells, faceCells };
}

/** The paws that grip the edge, drawn in front of the box the head peeks over. */
export function pawCells(variant: PxVariant = "peek"): Cell[] {
  const sh = SHAPES[variant];
  const out: Cell[] = [];
  // a small arch on each side, sitting on the edge of the box: three squares across, two high, open underneath
  for (const x0 of [-1, sh.w - 2]) for (const [i, j] of [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1]]) out.push({ x: x0 + i, y: 11 + j, c: "o" });
  return out;
}

/** Runs of equal colour along each row, so the picture is a few rectangles and not hundreds. */
export function runs(cells: readonly Cell[]): Array<{ x: number; y: number; w: number; c: PxColor }> {
  const sorted = [...cells].sort((a, b) => a.y - b.y || a.x - b.x);
  const out: Array<{ x: number; y: number; w: number; c: PxColor }> = [];
  for (const k of sorted) {
    const last = out[out.length - 1];
    if (last && last.y === k.y && last.c === k.c && last.x + last.w === k.x) last.w += 1;
    else out.push({ x: k.x, y: k.y, w: 1, c: k.c });
  }
  return out;
}

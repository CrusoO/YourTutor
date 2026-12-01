import { describe, expect, it } from "vitest";
import { PX_COLORS, pawCells, pixelAvatar, runs, type PxVariant } from "@/lib/jarvis/ui/pixel-avatar";
import type { Emotion } from "@/lib/jarvis/ui/emotion";

const EMOTIONS: Emotion[] = ["neutral", "happy", "listening", "thinking", "speaking", "surprised", "curious", "sleepy", "proud", "oops"];
const key = (x: number, y: number) => `${x},${y}`;

/** The pixel avatar: a closed outline, a face on the body, and ten different faces. */
describe("the pixel avatar", () => {
  for (const variant of ["peek", "mini"] as PxVariant[]) {
    it(`${variant}: every cell is inside the grid and no two cells share a place`, () => {
      for (const e of EMOTIONS) {
        const a = pixelAvatar(variant, e);
        const seen = new Set<string>();
        for (const c of a.cells) {
          expect(c.x >= 0 && c.x < a.w && c.y >= 0 && c.y < a.h, `${e} ${c.x},${c.y}`).toBe(true);
          expect(seen.has(key(c.x, c.y)), `${e} repeats ${c.x},${c.y}`).toBe(false);
          seen.add(key(c.x, c.y));
          expect(PX_COLORS[c.c]).toBeDefined();
        }
      }
    });

    it(`${variant}: the outline is closed (no body cell touches the outside) and a face never breaks it`, () => {
      for (const e of EMOTIONS) {
        const a = pixelAvatar(variant, e);
        const at = new Map(a.cells.map((c) => [key(c.x, c.y), c.c]));
        for (const c of a.cells) {
          if (c.c === "o") continue;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            expect(at.has(key(c.x + dx, c.y + dy)), `${e}: ${c.x},${c.y} is open to the outside`).toBe(true);
          }
        }
        const outlineOnly = pixelAvatar(variant, "neutral").cells.filter((c) => c.c === "o").map((c) => key(c.x, c.y));
        for (const k of outlineOnly) expect(at.get(k), `${e} lost outline ${k}`).toBe("o");
      }
    });

    it(`${variant}: every emotion has blue eyes and a mouth, and all ten faces are different`, () => {
      const faces = new Set<string>();
      for (const e of EMOTIONS) {
        const a = pixelAvatar(variant, e);
        const blue = a.faceCells.filter((c) => c.c === "b");
        expect(blue.length, e).toBeGreaterThanOrEqual(5);
        faces.add(JSON.stringify(a.faceCells.map((c) => key(c.x, c.y)).sort()));
      }
      expect(faces.size).toBe(EMOTIONS.length);
    });
  }

  it("the head has a lighter right side, and only the small face has blush", () => {
    const peek = pixelAvatar("peek");
    expect(peek.cells.some((c) => c.c === "s")).toBe(true);
    expect(peek.cells.some((c) => c.c === "c")).toBe(false);
    expect(pixelAvatar("mini").cells.some((c) => c.c === "c")).toBe(true);
  });

  it("has one paw on each side that stays off the middle, and the runs rebuild every cell", () => {
    const paws = pawCells();
    const a = pixelAvatar("peek");
    expect(paws.some((p) => p.x < 2) && paws.some((p) => p.x > a.w - 4)).toBe(true);
    expect(paws.every((p) => p.x < 4 || p.x > a.w - 5)).toBe(true);
    const total = runs(a.cells).reduce((n, r) => n + r.w, 0);
    expect(total).toBe(a.cells.length);
  });
});

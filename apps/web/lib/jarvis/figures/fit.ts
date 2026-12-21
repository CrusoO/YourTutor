/**
 * Fit a short label into a box of a given width (drawing units): split it over at most two lines and shrink the type
 * a little when it still would not fit. Widths are estimated (the canvas cannot measure text while rendering), so
 * the estimate is on the generous side. Pure, so a test can check that no label is wider than its box.
 */
export const GLYPH_EM = 0.62; // average glyph width in em for a bold system font; wide on purpose
export const MIN_LABEL_SIZE = 9;

export type FittedLabel = { lines: string[]; size: number };

export function estimateWidth(text: string, size: number): number {
  return Array.from(text).length * size * GLYPH_EM;
}

export function fitLabel(text: string, boxW: number, base = 13): FittedLabel {
  const room = Math.max(1, boxW - 4);
  if (estimateWidth(text, base) <= room) return { lines: [text], size: base };
  const words = text.split(/\s+/).filter(Boolean);
  let lines = [text];
  if (words.length > 1) {
    // the split point that makes the longest line shortest
    let best = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(" ");
      const b = words.slice(i).join(" ");
      const w = Math.max(Array.from(a).length, Array.from(b).length);
      if (w < best) {
        best = w;
        lines = [a, b];
      }
    }
  }
  const longest = Math.max(...lines.map((l) => Array.from(l).length));
  const size = Math.max(MIN_LABEL_SIZE, Math.min(base, room / (longest * GLYPH_EM)));
  return { lines, size: Math.round(size * 10) / 10 };
}

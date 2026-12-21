import { describe, expect, it } from "vitest";
import { copyTables } from "@/lib/jarvis/copy";
import { renderFigure } from "@/lib/jarvis/figures";
import { estimateWidth, fitLabel, MIN_LABEL_SIZE } from "@/lib/jarvis/figures/fit";
import { LENS_BOTTOM, LENS_HALF, LENS_TOP, LENS_X } from "@/lib/jarvis/optics/figure";
import type { FigureSpec, FigureView } from "@/lib/jarvis/types";

const CUES = ["image", "readouts", "ray1_in", "ray1_out", "ray3_in", "ray3_out", "focus"];
function lens(kind: "convex" | "concave"): FigureView {
  const f = kind === "convex" ? 0.1 : -0.1;
  const spec: FigureSpec = { id: "lens", params: { f, u: 0.3 }, data: { kind, unit: "cm", unitScale: 0.01 } };
  return renderFigure(spec, { params: spec.params, cues: CUES });
}

// The lens outline lives in this box (centre line LENS_X, tips at LENS_TOP and LENS_BOTTOM).
const LENS_BOX = { x0: LENS_X - LENS_HALF, x1: LENS_X + LENS_HALF, y0: LENS_TOP, y1: LENS_BOTTOM };
const overlaps = (a: { x0: number; x1: number; y0: number; y1: number }, b: typeof a) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

describe.each(["convex", "concave"] as const)("%s lens figure: nothing is drawn on the lens", (kind) => {
  const v = lens(kind);
  const tbl = copyTables();

  it("no text label overlaps the lens outline", () => {
    for (const s of v.shapes) {
      if (s.t !== "text") continue;
      const text = tbl[(s.text as { key: string }).key] ?? "";
      const w = estimateWidth(text, 12);
      const cx = s.x;
      const box = { x0: cx - w / 2, x1: cx + w / 2, y0: s.y - 12, y1: s.y + 3 };
      expect(overlaps(box, LENS_BOX), `label ${s.id} "${text}" at ${s.x},${s.y}`).toBe(false);
    }
  });

  it("no zone box overlaps the lens outline", () => {
    for (const z of v.zones) {
      expect(overlaps({ x0: z.x, x1: z.x + z.w, y0: z.y, y1: z.y + z.h }, LENS_BOX), `zone ${z.id}`).toBe(false);
    }
  });

  it("every zone label fits inside its zone box without being cut", () => {
    for (const z of v.zones) {
      const text = tbl[`optics.zone.short.${z.id}`];
      const fit = fitLabel(text, z.w);
      expect(fit.lines.length).toBeLessThanOrEqual(2);
      expect(fit.size).toBeGreaterThanOrEqual(MIN_LABEL_SIZE);
      for (const line of fit.lines) expect(estimateWidth(line, fit.size), `${z.id} "${line}"`).toBeLessThanOrEqual(z.w);
      expect(fit.lines.join(" ")).toBe(text);
    }
  });
});

describe("fitLabel", () => {
  it("leaves a label that fits on one line at full size", () => {
    expect(fitLabel("Beyond", 120)).toEqual({ lines: ["Beyond"], size: 13 });
  });
  it("splits a long label over two lines at the best word boundary", () => {
    expect(fitLabel("Beyond 2F", 40).lines).toEqual(["Beyond", "2F"]);
  });
});

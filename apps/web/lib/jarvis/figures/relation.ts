import { say } from "../copy";
import { formulaById } from "../formula/table";
import { computeUnknown, prettyUnit } from "../formula/solve";
import { goalReached } from "../formula/explore";
import type { Formula, Vals } from "../formula/types";
import { DIMS, unitText } from "../parse/dims";
import { fmt } from "../parse/format";
import type { FigureSpec, FigureState, FigureView, Readout, Shape, Zone } from "../types";

/**
 * A generic figure for any single-equation problem: one labelled bar per quantity. The student drags one input and the
 * output bar is recomputed from the formula, in code, on every move. spec.data = { formula, out, drag }, and
 * spec.params holds every variable in SI (the output's value is recomputed, so what is stored for it does not matter).
 * The handle sits at the end of the dragged bar, so the handle's x is linear in the dragged value across spec.drag.
 */
const W = 320;
const X0 = 12;
const TRACK = 296;
const ROW = 40;
const TOP = 10;

function withOutput(f: Formula, out: string, params: Vals): Vals {
  const v: Vals = { ...params };
  v[out] = computeUnknown(f, out, v);
  return v;
}

function unitAndScale(f: Formula, sym: string): { unit: string; scale: number } {
  const v = f.vars.find((x) => x.sym === sym);
  if (!v) return { unit: "", scale: 1 };
  if (v.show) return v.show;
  return { unit: prettyUnit(unitText(DIMS[v.dim])), scale: 1 };
}

export function render(spec: FigureSpec, state: FigureState): FigureView {
  const f = formulaById(String(spec.data?.formula ?? ""));
  if (!f) throw new Error(`unknown formula ${String(spec.data?.formula)}`);
  const out = String(spec.data?.out ?? "");
  const dragSym = String(spec.data?.drag ?? spec.drag?.param ?? "");
  if (!f.solve[out]) throw new Error(`formula ${f.id} cannot solve ${out}`);

  const init = withOutput(f, out, spec.params);
  const cur = withOutput(f, out, { ...spec.params, ...state.params });
  const out0 = init[out];

  const rows = f.vars.filter((v) => v.default === undefined || v.sym === out);
  const inputs = rows.filter((v) => v.sym !== out);
  const ordered = [...inputs, ...rows.filter((v) => v.sym === out)];

  // A fixed scale per bar so a doubled input really looks twice as long.
  const refs: Record<string, number> = {};
  const range = spec.drag ? [spec.drag.min, spec.drag.max] : null;
  for (const v of inputs) {
    const x0 = Math.abs(init[v.sym]);
    refs[v.sym] = v.sym === dragSym && range ? Math.max(Math.abs(range[0]), Math.abs(range[1])) : x0 > 0 ? 2 * x0 : 1;
  }
  let outRef = Math.abs(out0);
  if (range) {
    for (let i = 0; i <= 20; i++) {
      const x = range[0] + ((range[1] - range[0]) * i) / 20;
      const o = Math.abs(computeUnknown(f, out, { ...init, [dragSym]: x }));
      if (Number.isFinite(o)) outRef = Math.max(outRef, o);
    }
  }
  refs[out] = (Number.isFinite(outRef) && outRef > 0 ? outRef : 1) * 1.05;

  const shapes: Shape[] = [];
  const readouts: Readout[] = [];
  let handle: FigureView["handle"];
  ordered.forEach((v, i) => {
    const y = TOP + i * ROW;
    const isOut = v.sym === out;
    const cue = isOut ? "output" : "inputs";
    const value = cur[v.sym];
    const { unit, scale } = unitAndScale(f, v.sym);
    const frac = Number.isFinite(value) ? Math.min(1, Math.abs(value) / refs[v.sym]) : 0;
    shapes.push({ t: "text", id: `lab-${v.sym}`, x: X0, y: y + 12, text: say("core.fig.bar", { sym: v.sym, value: fmt(value / scale), unit }), style: "label", cue });
    shapes.push({ t: "rect", id: `track-${v.sym}`, x: X0, y: y + 18, w: TRACK, h: 10, style: "guide", cue });
    shapes.push({ t: "rect", id: `bar-${v.sym}`, x: X0, y: y + 18, w: Math.max(0, frac * TRACK), h: 10, style: isOut ? "barAccent" : "bar", cue });
    readouts.push({
      label: say("core.fig.readout.label", { sym: v.sym }),
      value: say("core.fig.readout.value", { value: fmt(value / scale), unit }),
    });
    if (v.sym === dragSym && spec.drag) {
      const box = { x: X0 + frac * TRACK - 8, y: y + 14, w: 16, h: 18 };
      handle = box;
      shapes.push({ t: "rect", id: "handle", ...box, style: "handle" });
    }
  });

  const zones: Zone[] = [];
  const predicates: Record<string, boolean> = {
    outputDoubled: goalReached(out0, cur[out], "outputDoubled"),
    outputHalved: goalReached(out0, cur[out], "outputHalved"),
  };

  return {
    viewBox: { w: W, h: TOP + ordered.length * ROW + 8 },
    alt: say("core.fig.alt", { eq: f.eq }),
    shapes,
    zones,
    readouts,
    handle,
    predicates,
  };
}

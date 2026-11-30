import type { FigureSpec, FigureState, FigureView } from "../types";
import { render as mirror } from "./mirror";
import { render as lens } from "./lens";
import { render as relation } from "./relation";
import { renderScene } from "../scene/render";

/** Every figure is a pure function from (spec, state) to shapes. The canvas only draws what it is given. */
const FIGURES: Record<string, (spec: FigureSpec, state: FigureState) => FigureView> = { mirror, lens, relation, scene: renderScene };

export function renderFigure(spec: FigureSpec, state: FigureState): FigureView {
  const fn = FIGURES[spec.id];
  if (!fn) throw new Error(`unknown figure ${spec.id}`);
  return fn(spec, state);
}

export function figureIds(): string[] {
  return Object.keys(FIGURES);
}

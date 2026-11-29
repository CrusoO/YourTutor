import type { FigureSpec, FigureState, FigureView } from "../types";
import { renderOptics } from "../optics/figure";

/** Convex and concave thin-lens figure: a pure function from (spec, state) to shapes. Which lens comes from spec.data.kind. */
export function render(spec: FigureSpec, state: FigureState): FigureView {
  return renderOptics("lens", spec, state);
}

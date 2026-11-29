import type { FigureSpec, FigureState, FigureView } from "../types";
import { renderOptics } from "../optics/figure";

/** Concave and convex mirror figure: a pure function from (spec, state) to shapes. Which mirror comes from spec.data.kind. */
export function render(spec: FigureSpec, state: FigureState): FigureView {
  return renderOptics("mirror", spec, state);
}

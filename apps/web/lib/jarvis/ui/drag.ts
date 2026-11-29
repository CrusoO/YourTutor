import type { DragSpec, FigureSpec, FigureState, FigureView } from "../types";

/** Maps a pointer x (viewBox units) to a dragged value, and keys to value changes. The figure alone knows where the handle sits. */
export interface DragMap {
  x0: number; // handle centre at drag.min
  x1: number; // handle centre at drag.max
}

export function handleCentre(view: FigureView): number | null {
  return view.handle ? view.handle.x + view.handle.w / 2 : null;
}

/** Ask the figure where the handle is at both ends of the range; the canvas never computes the figure itself. */
export function buildDragMap(
  spec: FigureSpec,
  state: FigureState,
  render: (spec: FigureSpec, state: FigureState) => FigureView,
): DragMap | null {
  const d = spec.drag;
  if (!d) return null;
  try {
    const at = (v: number) => handleCentre(render(spec, { ...state, params: { ...state.params, [d.param]: v } }));
    const x0 = at(d.min);
    const x1 = at(d.max);
    if (x0 === null || x1 === null || x0 === x1) return null;
    return { x0, x1 };
  } catch {
    return null;
  }
}

export function snap(value: number, d: DragSpec): number {
  const stepped = d.min + Math.round((value - d.min) / d.step) * d.step;
  return Number(Math.min(d.max, Math.max(d.min, stepped)).toPrecision(12));
}

export function valueAtX(map: DragMap, x: number, d: DragSpec): number {
  const t = (x - map.x0) / (map.x1 - map.x0);
  return snap(d.min + t * (d.max - d.min), d);
}

/** Arrow keys move one step, PageUp/PageDown ten, Home/End go to the ends. Returns null for other keys. */
export function keyValue(value: number, key: string, d: DragSpec): number | null {
  switch (key) {
    case "ArrowRight":
    case "ArrowUp":
      return snap(value + d.step, d);
    case "ArrowLeft":
    case "ArrowDown":
      return snap(value - d.step, d);
    case "PageUp":
      return snap(value + 10 * d.step, d);
    case "PageDown":
      return snap(value - 10 * d.step, d);
    case "Home":
      return d.min;
    case "End":
      return d.max;
    default:
      return null;
  }
}

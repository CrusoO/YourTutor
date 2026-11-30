import type * as T from "three";
import { buildHeart, HEART_PARTS } from "./heart3d";
import { buildLungs, LUNG_PARTS } from "./lungs3d";
import type { BuiltObject, Palette } from "./three-build";

/**
 * Objects built by code from maths, not from a handful of shapes. They are checked and shown like library objects (same scene, same
 * parts, same actions), but their geometry is richer and realistic. A scene names one by its id; nothing a model writes becomes geometry.
 */
export interface ProceduralDef {
  id: string;
  /** The part ids a scene may name. */
  parts: readonly string[];
  /** Starting turn of the object, in degrees (yaw, pitch). */
  view: [number, number];
  build: (three: typeof T, palette: Palette) => BuiltObject;
}

export const PROCEDURAL: ProceduralDef[] = [
  { id: "heart", parts: HEART_PARTS, view: [-14, 6], build: buildHeart },
  { id: "lungs", parts: LUNG_PARTS, view: [-10, 4], build: buildLungs },
];

export function proceduralById(id: string): ProceduralDef | undefined {
  return PROCEDURAL.find((p) => p.id === id);
}

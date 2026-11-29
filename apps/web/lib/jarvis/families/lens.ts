import type { Family } from "../types";
import { makeOpticsFamily } from "../optics/family";

/** Convex and concave thin lenses. Reads typed text on the device, builds the lesson, grades each decision. */
export const lensFamily: Family = makeOpticsFamily("lens");

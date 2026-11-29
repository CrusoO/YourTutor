import type { Family } from "../types";
import { makeOpticsFamily } from "../optics/family";

/** Concave and convex mirrors. Reads typed text on the device, builds the lesson, grades each decision. */
export const mirrorFamily: Family = makeOpticsFamily("mirror");

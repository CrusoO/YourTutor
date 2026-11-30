import { equationFamily } from "./families/equation";
import { formulaFamily } from "./families/formula";
import { lensFamily } from "./families/lens";
import { mirrorFamily } from "./families/mirror";
import { sceneFamily } from "./scene/family";
import type { Family } from "./types";

/**
 * The families the router reads with. `buildFamilies(extra)` adds more (tests use it with fakes). Order does not
 * matter; the router ranks by confidence and asks when two families tie.
 */
export function buildFamilies(extra: Family[] = []): Family[] {
  return [...extra, mirrorFamily, lensFamily, formulaFamily, equationFamily, sceneFamily];
}

export const FAMILIES: Family[] = buildFamilies();

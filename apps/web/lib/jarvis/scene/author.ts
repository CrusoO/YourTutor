import type { Say } from "../types";

/**
 * Scene text lives in the copy tables like all other text (a `Say` is a key plus parameters). Authoring a scene with plain
 * English strings is easier than naming a key for each, so this registry gives every string a stable key
 * ("scene.<id>.<n>") and collects the table. Another language ships its own table for the same keys.
 */
const registry: Record<string, string> = {};

/** Text for one scene: `const t = sceneText("cell"); t("Nucleus")` returns a Say and records the English. */
export function sceneText(sceneId: string): (text: string) => Say {
  let n = 0;
  return (text: string) => {
    const key = `scene.${sceneId}.${++n}`;
    registry[key] = text;
    return { key };
  };
}

/** Every scene string registered so far (the copy table for the scene area). */
export const sceneCopy: Record<string, string> = registry;

import type { Say } from "../types";
import type { Scene } from "./types";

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

/**
 * Scenes a model drew for one learner, kept in memory only for this visit (never stored, never shared). Their text lives in
 * its own table so it never mixes with the authored copy; `copy()` looks here when a key is not an authored one.
 */
export const dynamicCopy: Record<string, string> = {};
const dynamic = new Map<string, Scene>();
const MAX_DYNAMIC = 12;
let dynamicCount = 0;

/** A fresh id for a model-drawn scene: lower-case letters and digits, safe for the checker. */
export function newDynamicId(): string {
  dynamicCount += 1;
  return `m${dynamicCount.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function dynamicText(sceneId: string): (text: string) => Say {
  let n = 0;
  return (text: string) => {
    const key = `scene.${sceneId}.${++n}`;
    dynamicCopy[key] = text;
    return { key };
  };
}

export function forgetDynamicScene(id: string): void {
  dynamic.delete(id);
  const prefix = `scene.${id}.`;
  for (const k of Object.keys(dynamicCopy)) if (k.startsWith(prefix)) delete dynamicCopy[k];
}

export function rememberDynamicScene(scene: Scene): void {
  dynamic.set(scene.id, scene);
  while (dynamic.size > MAX_DYNAMIC) {
    const oldest = dynamic.keys().next().value as string;
    forgetDynamicScene(oldest);
  }
}

export function dynamicScene(id: string): Scene | undefined {
  return dynamic.get(id);
}

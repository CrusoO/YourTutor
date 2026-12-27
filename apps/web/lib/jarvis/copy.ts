import type { Say } from "./types";
import { askCopy } from "./copy.ask.en";
import { coreCopy } from "./copy.core.en";
import { opticsCopy } from "./copy.optics.en";
import { uiCopy } from "./copy.ui.en";
import { dynamicCopy, sceneCopy } from "./scene/author";
import "./scene/library"; // registers the scene text before the tables are built

/**
 * The one place a `Say` becomes text. Tables are per area so builders never edit the same file:
 * core (router, formulas, equations), optics (mirrors, lenses, diagnosis of optics), ui (screens).
 * Another language is added by shipping another set of tables and choosing it here; nothing in code names a language.
 * A missing key returns the key itself, and a test fails on any key that is used but missing.
 */
const EN: Record<string, string> = { ...coreCopy, ...opticsCopy, ...uiCopy, ...askCopy, ...sceneCopy, "scene.raw": "{text}" };

export function copyTables(): Record<string, string> {
  return EN;
}

/** The table `copy()` reads when none is passed: English unless a language has been switched on (see language.ts). */
let active: Record<string, string> = EN;
export function setActiveTable(table: Record<string, string> | null): void {
  active = table ?? EN;
}

export function copy(say: Say, table: Record<string, string> = active): string {
  const raw = table[say.key] ?? (table === active ? dynamicCopy[say.key] : undefined); // a model-drawn scene's words are looked up last
  if (raw === undefined) return say.key;
  const params = say.params ?? {};
  return raw.replace(/\{(\w+)\}/g, (_m, name: string) => (name in params ? String(params[name]) : `{${name}}`));
}

export function say(key: string, params?: Record<string, string | number>): Say {
  return params ? { key, params } : { key };
}

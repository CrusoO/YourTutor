import { copyTables, setActiveTable } from "./copy";
import { HI_OPTICS_TABLE } from "./signoff/hi-optics-unit";

/**
 * The learner's language for the screen, on this device only. Hindi is a DRAFT overlay on the English table: a key the Hindi draft does not
 * cover stays English, so nothing ever shows as a bare key. Switching is by `setHindi`; nothing here names a person or leaves the device.
 */
export const LANG_KEY = "yt_jarvis_lang";

let hindi = false;

export function hindiOn(): boolean {
  return hindi;
}

export function setHindi(on: boolean): void {
  hindi = on;
  setActiveTable(on ? { ...copyTables(), ...HI_OPTICS_TABLE() } : null);
}

export function readHindi(store: Pick<Storage, "getItem">): boolean {
  try {
    return store.getItem(LANG_KEY) === "hi";
  } catch {
    return false;
  }
}

export function writeHindi(store: Pick<Storage, "setItem" | "removeItem">, on: boolean): void {
  try {
    if (on) store.setItem(LANG_KEY, "hi");
    else store.removeItem(LANG_KEY);
  } catch {
    /* a private window: the choice just lasts until the page closes */
  }
}

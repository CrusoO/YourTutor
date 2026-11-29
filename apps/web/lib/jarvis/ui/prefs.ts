/** Per-device switches only (never anything typed). Storage can be blocked: every call is guarded. */
export const TUTOR_ON_KEY = "yt_jarvis_on";
export const CAPTIONS_KEY = "yt_jarvis_captions";

export function readFlag(key: string, fallback: boolean): boolean {
  try {
    const v = window.localStorage.getItem(key);
    return v === null ? fallback : v === "1";
  } catch {
    return fallback;
  }
}

export function writeFlag(key: string, on: boolean): void {
  try {
    window.localStorage.setItem(key, on ? "1" : "0");
  } catch {
    /* blocked: the choice lasts until the page closes */
  }
}

"use client";

import { useSyncExternalStore } from "react";

/**
 * Theme and Comfort settings (UI-2b). They live on the device only (localStorage), are applied to <html> as
 * data attributes and take effect without a reload. An inline script in app/layout.tsx applies the saved
 * values before first paint so the wrong theme never flashes.
 */
export type ThemeChoice = "auto" | "light" | "dark";
export type TextSize = "s" | "m" | "l";
export type Spacing = "normal" | "relaxed";
export type Motion = "auto" | "reduce";
export type Paper = "plain" | "grid";
/** Visual effects: "auto" shows glass and glow shapes unless the device asks for less (data saver, very low memory). */
export type Effects = "auto" | "reduce";
export type Comfort = { theme: ThemeChoice; text: TextSize; spacing: Spacing; motion: Motion; paper: Paper; effects: Effects };

export const COMFORT_KEY = "yt.comfort";
/** Dark is the default for a first visit; "auto" is the "Match my device" choice (no attribute: the CSS follows the device). */
export const DEFAULT_COMFORT: Comfort = { theme: "dark", text: "m", spacing: "normal", motion: "auto", paper: "plain", effects: "auto" };

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

/** Parse the stored JSON; anything unknown or damaged falls back to the default for that field. */
export function parseComfort(raw: string | null): Comfort {
  let data: Record<string, unknown> = {};
  try {
    const parsed = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object") data = parsed as Record<string, unknown>;
  } catch {
    /* damaged value: use defaults */
  }
  return {
    theme: pick(data.theme, ["auto", "light", "dark"], DEFAULT_COMFORT.theme),
    text: pick(data.text, ["s", "m", "l"], DEFAULT_COMFORT.text),
    spacing: pick(data.spacing, ["normal", "relaxed"], DEFAULT_COMFORT.spacing),
    motion: pick(data.motion, ["auto", "reduce"], DEFAULT_COMFORT.motion),
    paper: pick(data.paper, ["plain", "grid"], DEFAULT_COMFORT.paper),
    effects: pick(data.effects, ["auto", "reduce"], DEFAULT_COMFORT.effects),
  };
}

export function readComfort(): Comfort {
  try {
    return parseComfort(window.localStorage.getItem(COMFORT_KEY));
  } catch {
    return DEFAULT_COMFORT;
  }
}

/** Low-power hints from the browser: the data-saver flag, or 1 GB of memory or less. Missing hints mean "no". */
export function deviceWantsReducedEffects(nav: { connection?: { saveData?: boolean }; deviceMemory?: number } | undefined): boolean {
  if (!nav) return false;
  return nav.connection?.saveData === true || (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 1);
}

/** Put the settings on <html>. Dark and Light set data-theme; Auto sets data-theme="auto" so the CSS follows the device. */
export function applyComfort(c: Comfort, root: HTMLElement = document.documentElement): void {
  const set = (name: string, value: string | null) => (value === null ? root.removeAttribute(name) : root.setAttribute(name, value));
  set("data-theme", c.theme);
  set("data-text", c.text === "m" ? null : c.text);
  set("data-spacing", c.spacing === "normal" ? null : c.spacing);
  // Auto keeps the calm motion an audience theme may have set (lib/audience.ts); reduce always wins.
  set("data-motion", c.motion === "auto" ? (root.getAttribute("data-motion") === "calm" ? "calm" : null) : c.motion);
  set("data-paper", c.paper === "plain" ? null : c.paper);
  const reduced = c.effects === "reduce" || (typeof navigator !== "undefined" && deviceWantsReducedEffects(navigator as never));
  set("data-effects", reduced ? "reduce" : null);
}

/** True when the page is showing the dark palette right now (an explicit choice, or the device when the choice is "Match my device"). */
export function isDarkNow(root: HTMLElement = document.documentElement): boolean {
  const t = root.getAttribute("data-theme");
  if (t === "dark") return true;
  if (t === "light") return false;
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function saveComfort(c: Comfort): void {
  try {
    window.localStorage.setItem(COMFORT_KEY, JSON.stringify(c));
  } catch {
    /* storage can be blocked: the choice still applies for this visit */
  }
}

/**
 * Runs in <head> before the page paints. Keep it tiny and free of dependencies. With no saved theme the app is dark and the landing page alone (/ and /brownie) is light; a saved choice always wins. It also sets the document language
 * from the saved choice (so the right type rules apply on the first paint) and preloads only the Latin font files
 * used above the fold; a Hindi reader skips them (the Devanagari face is fetched only when a Devanagari glyph is drawn, see app/fonts.ts).
 */
export const COMFORT_INIT_SCRIPT = `(function(){var d=document.documentElement;try{var c=JSON.parse(localStorage.getItem("${COMFORT_KEY}")||"{}");var p=location.pathname;d.setAttribute("data-theme",c.theme==="light"||c.theme==="auto"||c.theme==="dark"?c.theme:(p==="/"||p==="/brownie")?"light":"dark");if(c.text==="s"||c.text==="l")d.setAttribute("data-text",c.text);if(c.spacing==="relaxed")d.setAttribute("data-spacing","relaxed");if(c.motion==="reduce")d.setAttribute("data-motion","reduce");if(c.paper==="grid")d.setAttribute("data-paper","grid");var a=localStorage.getItem("yt.audience");if(a==="college"||a==="work"){d.setAttribute("data-audience",a);d.setAttribute("data-density","compact");d.setAttribute("data-mascot","off");if(c.motion!=="reduce")d.setAttribute("data-motion","calm")}var n=navigator,k=n.connection;if(c.effects==="reduce"||(k&&k.saveData===true)||(typeof n.deviceMemory==="number"&&n.deviceMemory<=1))d.setAttribute("data-effects","reduce")}catch(e){}try{var l=localStorage.getItem("yt_locale");if(l==="hi")d.lang="hi";else{["geist-latin-300","geist-latin-400","geist-latin-500"].forEach(function(f){var a=document.createElement("link");a.rel="preload";a.setAttribute("as","font");a.type="font/woff2";a.setAttribute("crossorigin","anonymous");a.href="/fonts/"+f+".woff2";document.head.appendChild(a)})}}catch(e){}})();`;

/** Where the tap happened, so the new theme can grow out of it. A keyboard press has no position: use the button's centre. */
type TapLike = { clientX?: number; clientY?: number; detail?: number; currentTarget?: unknown };

function tapOrigin(tap: TapLike | undefined): { x: number; y: number } {
  const box = (tap?.currentTarget as { getBoundingClientRect?: () => DOMRect } | null | undefined)?.getBoundingClientRect?.();
  if (tap && typeof tap.clientX === "number" && typeof tap.clientY === "number" && (tap.detail ?? 1) > 0) return { x: tap.clientX, y: tap.clientY };
  if (box) return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  return { x: window.innerWidth / 2, y: 0 };
}

/**
 * The sidebar, rail and landing switch: flip between Light and Dark and remember it (the same setting as Settings > Comfort).
 * Where the browser supports View Transitions the new theme grows as a circle from the tap (CSS in app/tokens.css);
 * with Reduce motion, or without the API, it switches at once. Pass the click event to set the circle's centre.
 */
export function toggleTheme(tap?: TapLike): void {
  const next: Comfort = { ...readComfort(), theme: isDarkNow() ? "light" : "dark" };
  const apply = () => {
    applyComfort(next);
    saveComfort(next);
  };
  const root = document.documentElement;
  const doc = document as Document & { startViewTransition?: (update: () => void) => unknown };
  const still = root.getAttribute("data-motion") === "reduce" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
  if (typeof doc.startViewTransition !== "function" || still) {
    apply();
    return;
  }
  const { x, y } = tapOrigin(tap);
  root.style.setProperty("--vx", `${Math.round(x)}px`);
  root.style.setProperty("--vy", `${Math.round(y)}px`);
  try {
    doc.startViewTransition(apply);
  } catch {
    apply();
  }
}

// One store for the whole page: every control (sidebar switch, Settings dialog) reads and writes the same
// value, so changing one setting never undoes another.
let store: Comfort = DEFAULT_COMFORT;
let loaded = false;
const listeners = new Set<() => void>();

function ensureLoaded() {
  if (!loaded && typeof window !== "undefined") {
    loaded = true;
    store = readComfort();
  }
}

/** True only when the visitor has picked a theme (or Match my device). A saved text size alone is not a theme choice. */
function themeWasChosen(): boolean {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(COMFORT_KEY) || "{}") as { theme?: unknown } | null;
    return !!parsed && typeof parsed === "object" && ["auto", "light", "dark"].includes(parsed.theme as string);
  } catch {
    return false;
  }
}

export function updateComfort(patch: Partial<Comfort>): void {
  ensureLoaded();
  const chosen = "theme" in patch || themeWasChosen();
  store = { ...store, ...patch };
  if (chosen) {
    applyComfort(store);
    saveComfort(store);
  } else {
    // No theme picked yet: keep the theme the page opened with (the landing is light) and do not write one.
    const shown = document.documentElement.getAttribute("data-theme");
    applyComfort({ ...store, theme: shown === "light" || shown === "auto" || shown === "dark" ? shown : store.theme });
    const rest: Partial<Comfort> = { ...store };
    delete rest.theme;
    try {
      window.localStorage.setItem(COMFORT_KEY, JSON.stringify(rest));
    } catch {
      /* storage can be blocked: the choice still applies for this visit */
    }
  }
  listeners.forEach((listener) => listener());
}

/** Forget the cached value (tests only). */
export function resetComfortStore(): void {
  store = DEFAULT_COMFORT;
  loaded = false;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  ensureLoaded();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useComfort(): [Comfort, (patch: Partial<Comfort>) => void] {
  const comfort = useSyncExternalStore(subscribe, () => (ensureLoaded(), store), () => DEFAULT_COMFORT);
  return [comfort, updateComfort];
}

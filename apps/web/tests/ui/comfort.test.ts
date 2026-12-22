import { afterEach, describe, expect, it, vi } from "vitest";
import { applyComfort, COMFORT_INIT_SCRIPT, COMFORT_KEY, DEFAULT_COMFORT, deviceWantsReducedEffects, parseComfort, readComfort, resetComfortStore, saveComfort, toggleTheme, updateComfort } from "../../lib/comfort";

afterEach(() => {
  resetComfortStore();
  window.localStorage.clear();
  document.head.querySelectorAll('link[rel="preload"]').forEach((l) => l.remove());
  document.documentElement.lang = "";
  for (const a of ["data-theme", "data-text", "data-spacing", "data-motion", "data-paper", "data-effects"]) document.documentElement.removeAttribute(a);
});

describe("comfort settings", () => {
  it("defaults to the Dark theme, medium text, normal spacing, device motion and plain board paper", () => {
    expect(parseComfort(null)).toEqual(DEFAULT_COMFORT);
    expect(DEFAULT_COMFORT.theme).toBe("dark");
    expect(DEFAULT_COMFORT.paper).toBe("plain");
  });

  it("ignores damaged or unknown stored values field by field", () => {
    expect(parseComfort("{not json")).toEqual(DEFAULT_COMFORT);
    expect(parseComfort(JSON.stringify({ theme: "purple", text: "l", spacing: 3 }))).toEqual({ ...DEFAULT_COMFORT, text: "l" });
  });

  it("applies and clears the data attributes without a reload", () => {
    applyComfort({ theme: "dark", text: "l", spacing: "relaxed", motion: "reduce", paper: "grid", effects: "auto" });
    const root = document.documentElement;
    expect([root.dataset.theme, root.dataset.text, root.dataset.spacing, root.dataset.motion, root.dataset.paper]).toEqual(["dark", "l", "relaxed", "reduce", "grid"]);
    applyComfort(DEFAULT_COMFORT);
    expect(root.dataset.theme).toBe("dark"); // dark is the default; "Match my device" is data-theme="auto"
    applyComfort({ ...DEFAULT_COMFORT, theme: "auto" });
    expect(root.dataset.theme).toBe("auto");
    expect(root.hasAttribute("data-text")).toBe(false);
    expect(root.hasAttribute("data-paper")).toBe(false);
  });

  it("persists on the device and reads back", () => {
    saveComfort({ theme: "light", text: "s", spacing: "normal", motion: "auto", paper: "grid", effects: "reduce" });
    expect(readComfort()).toEqual({ theme: "light", text: "s", spacing: "normal", motion: "auto", paper: "grid", effects: "reduce" });
  });

  it("the pre-paint script sets the saved values on <html> and survives bad storage", () => {
    window.localStorage.setItem(COMFORT_KEY, JSON.stringify({ theme: "dark", text: "l", spacing: "relaxed", motion: "reduce", paper: "grid", effects: "auto" }));
    new Function(COMFORT_INIT_SCRIPT)();
    const root = document.documentElement;
    expect([root.dataset.theme, root.dataset.text, root.dataset.spacing, root.dataset.motion, root.dataset.paper]).toEqual(["dark", "l", "relaxed", "reduce", "grid"]);
    window.localStorage.setItem(COMFORT_KEY, "{broken");
    expect(() => new Function(COMFORT_INIT_SCRIPT)()).not.toThrow();
  });

  it("the landing page alone opens in light when the visitor has made no choice; a saved choice always wins", () => {
    const root = document.documentElement;
    const at = (path: string) => {
      window.history.pushState({}, "", path);
      root.removeAttribute("data-theme");
      new Function(COMFORT_INIT_SCRIPT)();
      return root.dataset.theme;
    };
    window.localStorage.removeItem(COMFORT_KEY);
    expect(at("/")).toBe("light");
    expect(at("/brownie")).toBe("light");
    expect(at("/ask")).toBe("dark"); // the app keeps its default
    expect(at("/subjects")).toBe("dark");
    window.localStorage.setItem(COMFORT_KEY, JSON.stringify({ theme: "dark" }));
    expect(at("/")).toBe("dark");
    window.localStorage.setItem(COMFORT_KEY, JSON.stringify({ theme: "auto" }));
    expect(at("/")).toBe("auto");
    window.localStorage.setItem(COMFORT_KEY, JSON.stringify({ theme: "light" }));
    expect(at("/ask")).toBe("light");
    window.history.pushState({}, "", "/");
  });

  it("Reduce effects is on when chosen and on its own for data-saver or very low memory hints", () => {
    applyComfort({ ...DEFAULT_COMFORT, effects: "reduce" });
    expect(document.documentElement.dataset.effects).toBe("reduce");
    applyComfort(DEFAULT_COMFORT);
    expect(document.documentElement.hasAttribute("data-effects")).toBe(false);
    expect(deviceWantsReducedEffects({ connection: { saveData: true } })).toBe(true);
    expect(deviceWantsReducedEffects({ deviceMemory: 1 })).toBe(true);
    expect(deviceWantsReducedEffects({ deviceMemory: 8, connection: { saveData: false } })).toBe(false);
    expect(deviceWantsReducedEffects(undefined)).toBe(false);
  });

  it("the pre-paint script sets the document language and preloads Latin fonts only for English", () => {
    window.localStorage.setItem("yt_locale", "hi");
    new Function(COMFORT_INIT_SCRIPT)();
    expect(document.documentElement.lang).toBe("hi");
    expect(document.head.querySelectorAll('link[rel="preload"]').length).toBe(0);
    window.localStorage.setItem("yt_locale", "en");
    new Function(COMFORT_INIT_SCRIPT)();
    expect(document.head.querySelectorAll('link[rel="preload"][as="font"]').length).toBe(3);
    document.head.querySelectorAll('link[rel="preload"]').forEach((l) => l.remove());
    document.documentElement.lang = "";
  });

  it("changing one setting never undoes another (the Settings dialog bug)", () => {
    updateComfort({ text: "l" });
    updateComfort({ spacing: "relaxed" });
    updateComfort({ theme: "dark" });
    expect(readComfort()).toEqual({ theme: "dark", text: "l", spacing: "relaxed", motion: "auto", paper: "plain", effects: "auto" });
    expect(document.documentElement.dataset.text).toBe("l");
  });
});

describe("the Light/Dark switch", () => {
  const doc = document as unknown as { startViewTransition?: unknown };
  afterEach(() => {
    doc.startViewTransition = undefined;
    document.documentElement.style.removeProperty("--vx");
    document.documentElement.style.removeProperty("--vy");
  });

  it("switches at once and remembers it when the browser has no View Transitions", () => {
    applyComfort({ ...DEFAULT_COMFORT, theme: "dark" });
    toggleTheme();
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(readComfort().theme).toBe("light");
    toggleTheme();
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("grows the new theme from the tap when View Transitions exist", () => {
    applyComfort({ ...DEFAULT_COMFORT, theme: "dark" });
    const start = vi.fn((update: () => void) => update());
    doc.startViewTransition = start;
    toggleTheme({ clientX: 120.4, clientY: 33.6, detail: 1 });
    expect(start).toHaveBeenCalledTimes(1);
    expect(document.documentElement.style.getPropertyValue("--vx")).toBe("120px");
    expect(document.documentElement.style.getPropertyValue("--vy")).toBe("34px");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("does not animate when Reduce motion is on", () => {
    applyComfort({ ...DEFAULT_COMFORT, theme: "dark", motion: "reduce" });
    const start = vi.fn((update: () => void) => update());
    doc.startViewTransition = start;
    toggleTheme({ clientX: 5, clientY: 5, detail: 1 });
    expect(start).not.toHaveBeenCalled();
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("still switches if the transition call throws", () => {
    applyComfort({ ...DEFAULT_COMFORT, theme: "dark" });
    doc.startViewTransition = () => {
      throw new Error("not now");
    };
    toggleTheme({ clientX: 1, clientY: 1, detail: 1 });
    expect(document.documentElement.dataset.theme).toBe("light");
  });
  it("a saved text size is not a theme choice: the landing page stays light and the theme is not written", () => {
    const root = document.documentElement;
    window.history.pushState({}, "", "/");
    window.localStorage.setItem(COMFORT_KEY, JSON.stringify({ text: "l" }));
    new Function(COMFORT_INIT_SCRIPT)();
    expect(root.dataset.theme).toBe("light");
    resetComfortStore();
    updateComfort({ spacing: "relaxed" });
    expect(root.dataset.theme).toBe("light"); // changing another setting must not flip the page to the dark default
    expect(root.dataset.text).toBe("l");
    const saved = JSON.parse(window.localStorage.getItem(COMFORT_KEY) || "{}");
    expect(saved.theme).toBeUndefined();
    expect(saved.spacing).toBe("relaxed");
    updateComfort({ theme: "dark" });
    expect(JSON.parse(window.localStorage.getItem(COMFORT_KEY) || "{}").theme).toBe("dark");
    expect(root.dataset.theme).toBe("dark");
  });
});

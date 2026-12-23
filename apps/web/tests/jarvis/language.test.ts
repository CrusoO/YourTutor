import { afterEach, describe, expect, it } from "vitest";
import { copy, say } from "@/lib/jarvis/copy";
import { hindiOn, LANG_KEY, readHindi, setHindi, writeHindi } from "@/lib/jarvis/language";

afterEach(() => setHindi(false));

describe("the screen language (Hindi draft, on this device)", () => {
  it("is English until switched on, and back to English when switched off", () => {
    const en = copy(say("optics.title.mirror_conv"));
    expect(en).toBe("Concave mirror");
    setHindi(true);
    expect(hindiOn()).toBe(true);
    expect(copy(say("optics.title.mirror_conv"))).toBe("अवतल दर्पण");
    setHindi(false);
    expect(copy(say("optics.title.mirror_conv"))).toBe(en);
  });
  it("keeps English for any key the Hindi draft does not cover, never a bare key", () => {
    setHindi(true);
    const t = copy(say("ui.hello"));
    expect(t).not.toBe("ui.hello");
    expect(t).toMatch(/Brownie/);
  });
  it("fills in numbers in Hindi lines", () => {
    setHindi(true);
    expect(copy(say("optics.val.dist", { n: 30, unit: "cm" }))).toBe("30 cm");
    expect(copy(say("optics.goal.small.win", { c: "C" }))).toContain("C के पार");
  });
  it("is remembered on the device only, and a blocked store is harmless", () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
    expect(readHindi(store)).toBe(false);
    writeHindi(store, true);
    expect(m.get(LANG_KEY)).toBe("hi");
    expect(readHindi(store)).toBe(true);
    writeHindi(store, false);
    expect(readHindi(store)).toBe(false);
    const blocked = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); }, removeItem: () => { throw new Error("no"); } };
    expect(readHindi(blocked)).toBe(false);
    expect(() => writeHindi(blocked, true)).not.toThrow();
  });
});

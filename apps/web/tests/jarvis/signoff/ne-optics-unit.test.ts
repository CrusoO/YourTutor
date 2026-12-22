import { describe, expect, it } from "vitest";
import { copyTables } from "@/lib/jarvis/copy";
import { NE_OPTICS, NE_OPTICS_STATUS, NE_OPTICS_TABLE, neOpticsUnitLines } from "@/lib/jarvis/signoff/ne-optics-unit";
import { OPTICS_FIGURE_KEYS, OPTICS_FIXED_KEYS, opticsUnitLines } from "@/lib/jarvis/signoff/optics-unit";
import { fingerprint, stampOf } from "@/lib/jarvis/signoff/unit";

const EN = copyTables();
const ph = (t: string) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const nums = (t: string) => (t.match(/\d+/g) ?? []).join(",");
/** Lines that are a letter, a point name or a bare template, so they carry no Devanagari. */
const NO_WORDS = new Set(["optics.pt.P", "optics.pt.F", "optics.pt.C", "optics.pt.O", "optics.pt.2F", "optics.val.dist", "optics.val.dash", "optics.guess.mark"]);

describe("the Nepali draft of the mirrors-and-lenses unit", () => {
  it("is a draft, and the app's copy tables never read it", () => {
    expect(NE_OPTICS_STATUS).toBe("draft");
    const values = new Set(Object.values(EN));
    for (const [k, v] of Object.entries(NE_OPTICS)) if (!NO_WORDS.has(k)) expect(values.has(v), k).toBe(false);
  });
  it("covers every key the unit says, and names no key that does not exist", () => {
    for (const k of Object.keys(EN).filter((k) => k.startsWith("optics."))) expect(NE_OPTICS[k], k).toBeTruthy();
    for (const k of [...OPTICS_FIXED_KEYS, ...OPTICS_FIGURE_KEYS]) expect(NE_OPTICS[k], k).toBeTruthy();
    for (const k of Object.keys(NE_OPTICS)) expect(EN[k], k).toBeDefined();
  });
  it("renders every real lesson line in Nepali: no line falls back to a bare key", () => {
    const ne = opticsUnitLines(NE_OPTICS_TABLE());
    const en = opticsUnitLines();
    expect(ne.length).toBe(en.length);
    for (const l of ne) if (!l.label.includes(".problem") && !l.label.endsWith(".checked")) expect(l.text, l.label).not.toMatch(/^(optics|session|ui)\.[\w.]+$/);
  });
  it("keeps every {placeholder} and every number of the English", () => {
    for (const [k, v] of Object.entries(NE_OPTICS)) {
      expect(ph(v), k).toEqual(ph(EN[k]));
      expect(nums(v), k).toBe(nums(EN[k]));
    }
  });
  it("is Nepali: Devanagari in every line that has words", () => {
    for (const [k, v] of Object.entries(NE_OPTICS)) if (!NO_WORDS.has(k)) expect(v, k).toMatch(/[\u0900-\u097F]/);
  });
  it("uses the polite 'tapai' form and no Hindi-only forms", () => {
    for (const [k, v] of Object.entries(NE_OPTICS)) {
      expect(v, k).not.toMatch(/(^|\s)(तिमी|तँ|तिम्रो|तिमीले)(\s|।|$)/);
      expect(v, k).not.toMatch(/(कीजिए|दीजिए|जिए|(^|\s)है(\s|।|$)|आप)/);
    }
  });
  it("uses no gendered first person for the learner", () => {
    for (const [k, v] of Object.entries(NE_OPTICS)) expect(v, k).not.toMatch(/(अड्किएकी|बुझेकी|सिकेकी)/);
  });
  it("did not change the English unit: its stamp is the one the teacher's sheet carries", async () => {
    expect(stampOf((await fingerprint(opticsUnitLines()))!)).toBe("2244ac838169eca6");
  });
  it("has its own stamp, which changes if the Nepali changes", async () => {
    const lines = neOpticsUnitLines();
    const a = stampOf((await fingerprint(lines))!);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(a).not.toBe("2244ac838169eca6");
    const edited = lines.map((l, i) => (i === 3 ? { ...l, text: l.text + "।" } : l));
    expect(stampOf((await fingerprint(edited))!)).not.toBe(a);
  });
});

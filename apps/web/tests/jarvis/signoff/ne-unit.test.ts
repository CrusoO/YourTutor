import { describe, expect, it } from "vitest";
import { copyTables } from "@/lib/jarvis/copy";
import { EQ_GAPS } from "@/lib/jarvis/probe/level-eq";
import { HI_DRAFT, rulesUsedBySamples } from "@/lib/jarvis/signoff/hi-unit";
import { NE_DRAFT, NE_STATUS, neSources, neUnitLines, placeholdersOf } from "@/lib/jarvis/signoff/ne-unit";
import { fingerprint, stampOf } from "@/lib/jarvis/signoff/unit";

describe("the Nepali draft of the equations unit", () => {
  const sources = neSources();
  it("is a draft, and the app's copy tables never read it", () => {
    expect(NE_STATUS).toBe("draft");
    const values = new Set(Object.values(copyTables()));
    for (const [id, ne] of Object.entries(NE_DRAFT)) expect(values.has(ne), id).toBe(false);
  });
  it("covers every English source line, and has nothing extra", () => {
    for (const s of sources) expect(NE_DRAFT[s.id], s.id).toBeTruthy();
    expect(new Set(Object.keys(NE_DRAFT))).toEqual(new Set(sources.map((s) => s.id)));
  });
  it("covers every rule the sample equations use, and all five slips", () => {
    for (const r of rulesUsedBySamples()) expect(NE_DRAFT[`rule.${r}`], r).toBeTruthy();
    for (const id of Object.keys(EQ_GAPS)) expect(NE_DRAFT[`gap.${id}.fix`], id).toBeTruthy();
  });
  it("keeps every {placeholder} of the English, and adds none", () => {
    for (const s of sources) expect(placeholdersOf(NE_DRAFT[s.id]), s.id).toEqual(placeholdersOf(s.en));
  });
  it("is Nepali: every line has Devanagari and none is the English copied over", () => {
    for (const s of sources) {
      expect(NE_DRAFT[s.id], s.id).toMatch(/[ऀ-ॿ]/);
      expect(NE_DRAFT[s.id], s.id).not.toBe(s.en);
    }
  });
  it("is not the Hindi draft in disguise: no line equals the Hindi, and no Hindi-only forms", () => {
    for (const s of sources) {
      expect(NE_DRAFT[s.id], s.id).not.toBe(HI_DRAFT[s.id]);
      expect(NE_DRAFT[s.id], s.id).not.toMatch(/(कीजिए|दीजिए|जिए|(^|\s)है(\s|।|$)|आप|का मान)/);
    }
  });
  it("keeps the numbers of each worked line the same as the English", () => {
    const nums = (t: string) => (t.match(/\d+/g) ?? []).join(",");
    for (const s of sources) expect(nums(NE_DRAFT[s.id]), s.id).toBe(nums(s.en));
  });
  it("uses the polite 'tapai' form, never the casual 'timi' or 'ta'", () => {
    for (const s of sources) expect(NE_DRAFT[s.id], s.id).not.toMatch(/(^|\s)(तिमी|तँ|तिम्रो|तिमीले)(\s|।|$)/);
  });
  it("uses no gendered first person for the learner", () => {
    for (const s of sources) expect(NE_DRAFT[s.id], s.id).not.toMatch(/(अड्किएकी|अड्किएको\s*छु|बुझेकी|सिकेकी)/);
  });
  it("has its own stamp, which changes if the Nepali changes", async () => {
    const lines = neUnitLines();
    const a = stampOf((await fingerprint(lines))!);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    const edited = lines.map((l, i) => (i === 2 ? { ...l, text: l.text + "।" } : l));
    expect(stampOf((await fingerprint(edited))!)).not.toBe(a);
  });
});

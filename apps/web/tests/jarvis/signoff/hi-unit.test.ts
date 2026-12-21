import { describe, expect, it } from "vitest";
import { copyTables } from "@/lib/jarvis/copy";
import { EQ_GAPS } from "@/lib/jarvis/probe/level-eq";
import { HI_DRAFT, HI_STATUS, hiSources, hiUnitLines, placeholdersOf, rulesUsedBySamples } from "@/lib/jarvis/signoff/hi-unit";
import { fingerprint, stampOf } from "@/lib/jarvis/signoff/unit";

describe("the Hindi draft of the equations unit", () => {
  const sources = hiSources();
  it("is a draft, and the app's copy tables never read it", () => {
    expect(HI_STATUS).toBe("draft");
    const values = new Set(Object.values(copyTables()));
    for (const [id, hi] of Object.entries(HI_DRAFT)) expect(values.has(hi), id).toBe(false);
  });
  it("covers every English source line, and has nothing extra", () => {
    for (const s of sources) expect(HI_DRAFT[s.id], s.id).toBeTruthy();
    expect(new Set(Object.keys(HI_DRAFT))).toEqual(new Set(sources.map((s) => s.id)));
  });
  it("covers every rule the sample equations use, and all five slips", () => {
    for (const r of rulesUsedBySamples()) expect(HI_DRAFT[`rule.${r}`], r).toBeTruthy();
    for (const id of Object.keys(EQ_GAPS)) expect(HI_DRAFT[`gap.${id}.fix`], id).toBeTruthy();
  });
  it("keeps every {placeholder} of the English, and adds none", () => {
    for (const s of sources) expect(placeholdersOf(HI_DRAFT[s.id]), s.id).toEqual(placeholdersOf(s.en));
  });
  it("is Hindi: every line has Devanagari and none is the English copied over", () => {
    for (const s of sources) {
      const hi = HI_DRAFT[s.id];
      expect(hi, s.id).toMatch(/[\u0900-\u097F]/);
      expect(hi, s.id).not.toBe(s.en);
    }
  });
  it("keeps the numbers of each worked line the same as the English", () => {
    const nums = (t: string) => (t.match(/\d+/g) ?? []).join(",");
    for (const s of sources) expect(nums(HI_DRAFT[s.id]), s.id).toBe(nums(s.en));
  });
  it("uses no gendered first person for the learner", () => {
    for (const s of sources) expect(HI_DRAFT[s.id], s.id).not.toMatch(/(अटका|अटकी|समझा|समझी|सीखा|सीखी)\b/);
  });
  it("has its own stamp, which changes if the Hindi changes", async () => {
    const lines = hiUnitLines();
    const a = stampOf((await fingerprint(lines))!);
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    const edited = lines.map((l, i) => (i === 2 ? { ...l, text: l.text + "।" } : l));
    expect(stampOf((await fingerprint(edited))!)).not.toBe(a);
  });
});

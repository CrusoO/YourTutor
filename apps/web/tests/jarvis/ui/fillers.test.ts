import { describe, expect, it } from "vitest";
import { ALL_FILLERS, FILLER_DELAY_MS, pickFiller, wantsFiller } from "@/lib/jarvis/ui/fillers";

describe("the sounds Brownie makes while she thinks", () => {
  it("never repeats the last one, whatever the dice say", () => {
    for (const roll of [0, 0.2, 0.5, 0.99]) {
      let last = -1;
      let lastText = "";
      for (let i = 0; i < 12; i++) {
        const f = pickFiller("en", "explain gravity", last, () => roll);
        expect(f.text).not.toBe(lastText);
        last = f.index;
        lastText = f.text;
      }
    }
  });

  it("is gentler when the learner says it is hard or that they are lost", () => {
    for (const said of ["organic chemistry is very hard for me", "I'm so lost", "I don't understand this at all", "i cant get it", "I am confused"]) {
      const f = pickFiller("en", said, -1, () => 0);
      expect(f.text).toMatch(/slowly|simple way/);
    }
    expect(pickFiller("en", "what is a lever", -1, () => 0).text).not.toMatch(/slowly|simple way/);
  });

  it("speaks Hindi lines for a Hindi learner, gentler for one who says it is hard", () => {
    const normal = pickFiller("hi", "गुरुत्वाकर्षण क्या है", -1, () => 0);
    const lost = pickFiller("hi", "यह बहुत मुश्किल है", -1, () => 0);
    expect(normal.text).toMatch(/[ऀ-ॿ]/);
    expect(ALL_FILLERS.hi).toContain(normal.text);
    expect(ALL_FILLERS.hi).toContain(lost.text);
    expect(lost.text).not.toBe(normal.text);
  });

  it("only ever says one of its authored lines, and every one is short enough to say in a breath", () => {
    for (const line of [...ALL_FILLERS.en, ...ALL_FILLERS.hi]) expect(line.split(/\s+/).length).toBeLessThanOrEqual(12);
    expect(ALL_FILLERS.en).toContain(pickFiller("en", "hello", -1).text);
  });

  it("waits a moment first, so a quick answer is not preceded by a filler", () => {
    expect(FILLER_DELAY_MS).toBeGreaterThanOrEqual(600);
    expect(FILLER_DELAY_MS).toBeLessThanOrEqual(1100);
  });

  it("is not made for a very short message: a person just answers \"yes\"", () => {
    for (const t of ["yes", "ok", "no thanks", "hint please", "  "]) expect(wantsFiller(t)).toBe(false);
    for (const t of ["explain how a rocket works", "I do not understand this part", "why is the sky blue"]) expect(wantsFiller(t)).toBe(true);
  });
});

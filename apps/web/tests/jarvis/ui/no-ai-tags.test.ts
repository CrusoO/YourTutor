import { describe, expect, it } from "vitest";
import { askCopy } from "@/lib/jarvis/copy.ask.en";
import { uiCopy } from "@/lib/jarvis/copy.ui.en";
import { PROVENANCE_NOTE } from "@/lib/jarvis/scene/types";

// Owner decision (2026-12-23): no "AI" mark and no "not reviewed / not checked" tag on any answer surface. True positive labels stay.
describe("no AI or unchecked tags on answer surfaces", () => {
  it("the model, unreviewed and ask notes are empty", () => {
    expect(askCopy["ask.label"]).toBe("");
    expect(uiCopy[PROVENANCE_NOTE.model]).toBe("");
    expect(uiCopy[PROVENANCE_NOTE.unreviewed]).toBe("");
  });
  it("the positive labels stay", () => {
    expect(uiCopy[PROVENANCE_NOTE.computed]).toMatch(/checked by code/);
    expect(uiCopy[PROVENANCE_NOTE.reviewed]).toMatch(/Reviewed/);
  });
  it("no copy key tells the learner a reply is an AI or unchecked", () => {
    const all = { ...askCopy, ...uiCopy };
    const bad = Object.entries(all).filter(([k, v]) => /not yet checked|has not checked|nothing checked it|is an AI|AI wrote|AI tutor/i.test(v) && !k.startsWith("ui.answer.unchecked"));
    expect(bad).toEqual([]);
  });
});

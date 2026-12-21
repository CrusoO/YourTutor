import { describe, expect, it } from "vitest";
import manifest from "@/lib/jarvis/signoff/manifest.json";
import { verifySignoff, type Manifest } from "@/lib/jarvis/signoff/check";
import { OPTICS_UNIT_ID, opticsUnitLines, opticsUnitOf } from "@/lib/jarvis/signoff/optics-unit";
import { fingerprint, stampOf, UNIT_ID } from "@/lib/jarvis/signoff/unit";

const signed = async (): Promise<Manifest> => ({
  [OPTICS_UNIT_ID]: { stamp: stampOf((await fingerprint(opticsUnitLines()))!), reviewer: "A. Teacher", role: "Science teacher, Class 10", signed_on: "2026-12-21" },
});

describe("the mirrors-and-lenses sign-off", () => {
  it("ships unsigned, for both units", async () => {
    expect((manifest as Manifest)[OPTICS_UNIT_ID]).toBeNull();
    expect((manifest as Manifest)[UNIT_ID]).toBeNull();
    expect(await verifySignoff(OPTICS_UNIT_ID)).toBeNull();
  });
  it("counts for the current words and stops when a line changes", async () => {
    const m = await signed();
    expect((await verifySignoff(OPTICS_UNIT_ID, m))?.reviewer).toBe("A. Teacher");
    const edited = opticsUnitLines().map((l, i) => (i === 5 ? { ...l, text: l.text + " (edited)" } : l));
    expect(await verifySignoff(OPTICS_UNIT_ID, m, edited)).toBeNull();
  });
  it("a sign-off for one unit does not apply to the other", async () => {
    const m = await signed();
    expect(await verifySignoff(UNIT_ID, { [UNIT_ID]: m[OPTICS_UNIT_ID] })).toBeNull();
  });
  it("applies only to mirror and lens lessons", () => {
    expect(opticsUnitOf({ family: "mirror" })).toBe(OPTICS_UNIT_ID);
    expect(opticsUnitOf({ family: "lens" })).toBe(OPTICS_UNIT_ID);
    for (const f of ["equation", "formula", "scene", "circuit"]) expect(opticsUnitOf({ family: f }), f).toBeNull();
  });
});

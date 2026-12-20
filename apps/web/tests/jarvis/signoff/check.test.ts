import { describe, expect, it } from "vitest";
import manifest from "@/lib/jarvis/signoff/manifest.json";
import { verifySignoff, wellFormed, type Manifest } from "@/lib/jarvis/signoff/check";
import { fingerprint, stampOf, unitLines, UNIT_ID } from "@/lib/jarvis/signoff/unit";

const signed = async (over: Record<string, unknown> = {}): Promise<Manifest> => ({
  [UNIT_ID]: { stamp: stampOf((await fingerprint(unitLines()))!), reviewer: "A. Teacher", role: "Maths teacher, Class 10", signed_on: "2026-12-21", ...over },
});

describe("a sign-off applies only while it is true", () => {
  it("nobody has signed: there is no sign-off (the shipped state)", async () => {
    expect(await verifySignoff(UNIT_ID)).toBeNull();
    expect(await verifySignoff(UNIT_ID, { [UNIT_ID]: null })).toBeNull();
    expect(await verifySignoff("a-unit-nobody-knows", {})).toBeNull();
  });

  it("a real entry for the current words counts", async () => {
    const got = await verifySignoff(UNIT_ID, await signed());
    expect(got?.reviewer).toBe("A. Teacher");
  });

  it("the same entry stops counting the moment any line changes", async () => {
    const m = await signed();
    const edited = unitLines().map((l, i) => (i === 3 ? { ...l, text: l.text + " " + "(edited)" } : l));
    expect(await verifySignoff(UNIT_ID, m, edited)).toBeNull();
  });

  it("a stamp for different words does not count", async () => {
    expect(await verifySignoff(UNIT_ID, await signed({ stamp: "0123456789abcdef" }))).toBeNull();
  });

  it("a half-filled entry never counts", async () => {
    for (const over of [{ reviewer: "" }, { reviewer: "   " }, { role: "" }, { signed_on: "yesterday" }, { stamp: "short" }]) {
      expect(await verifySignoff(UNIT_ID, await signed(over)), JSON.stringify(over)).toBeNull();
    }
    expect(wellFormed(undefined)).toBeNull();
    expect(wellFormed("text")).toBeNull();
  });

  it("with no crypto in the browser there is no sign-off, never a guess", async () => {
    const real = globalThis.crypto;
    Object.defineProperty(globalThis, "crypto", { value: undefined, configurable: true });
    try {
      expect(await verifySignoff(UNIT_ID, await signed().catch(() => ({ [UNIT_ID]: null })))).toBeNull();
    } finally {
      Object.defineProperty(globalThis, "crypto", { value: real, configurable: true });
    }
  });
});

describe("the manifest that ships", () => {
  it("has an entry for the unit, and the entry is either empty or well formed", () => {
    expect(Object.keys(manifest)).toContain(UNIT_ID);
    for (const entry of Object.values(manifest as Manifest)) {
      if (entry !== null) expect(wellFormed(entry)).not.toBeNull();
    }
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { jarvisRecheckEnabled } from "@/lib/flags";
import { expectedZones } from "@/lib/jarvis/optics/regions";
import { OPTICS_GAPS, OPTICS_QUESTION, opticsGapsFor, opticsTwinFor } from "@/lib/jarvis/probe/optics-gaps";
import { ALL_GAPS, twinForAny } from "@/lib/jarvis/probe/registry";
import { addNotes, readNotes, recordCheck } from "@/lib/jarvis/probe/notebook";
import { OPTICS_MISCONCEPTIONS } from "@/lib/jarvis/diagnosis/optics";

afterEach(() => vi.unstubAllEnvs());

/** The numbers each question states, in cm: the focal length and the object distance of "A candle is U cm in front of a concave mirror, f = F cm". */
const numbersOf = (ask: string) => {
  const m = ask.match(/(\d+) cm in front of a concave mirror[^0-9]*(\d+) cm/);
  return { u: Number(m![1]), f: Number(m![2]) };
};

describe("the two concave-mirror mistakes the notebook can keep", () => {
  it("have words, are registered with the other gaps, and each has a re-check question", () => {
    for (const g of Object.values(OPTICS_GAPS)) {
      expect(g.name.length).toBeGreaterThan(5);
      expect(g.fix.length).toBeGreaterThan(30);
      expect(ALL_GAPS[g.id]).toBe(g);
      expect(twinForAny(g.id), g.id).toBe(opticsTwinFor(g.id));
      expect(opticsTwinFor(g.id), g.id).not.toBeNull();
    }
    expect(Object.keys(OPTICS_GAPS).sort()).toEqual(["mirror-image-behind", "mirror-image-near-pole"]);
  });
  it("the re-check is a new-numbers version of the same idea, with one right answer checked by the optics maths", () => {
    const q = OPTICS_QUESTION;
    const twin = q.twin!;
    const a = numbersOf(q.ask);
    const b = numbersOf(twin.ask);
    expect(b.u === a.u && b.f === a.f).toBe(false); // new numbers
    for (const item of [q, twin]) {
      const { u, f } = numbersOf(item.ask);
      const right = item.options.filter((o) => !o.gap);
      expect(right.length, item.id).toBe(1);
      expect(expectedZones("mirror_conv", f, u), item.id).toContain(right[0].id);
      for (const o of item.options.filter((o) => o.gap)) expect(ALL_GAPS[o.gap!], `${item.id}:${o.id}`).toBeDefined();
      expect(new Set(item.options.map((o) => o.gap).filter(Boolean))).toEqual(new Set(Object.keys(OPTICS_GAPS)));
    }
  });
  it("every wrong choice is the very mistake the lesson names for it", () => {
    for (const o of OPTICS_QUESTION.twin!.options.filter((o) => o.gap)) {
      expect(OPTICS_MISCONCEPTIONS[o.gap === "mirror-image-behind" ? "JV.MIRROR.IMAGE_BEHIND" : "JV.MIRROR.IMAGE_NEAR_POLE"]).toBeDefined();
    }
  });
  it("opticsGapsFor turns a lesson's mistakes into the notes to keep, once each, and ignores every other mistake", () => {
    expect(opticsGapsFor(["JV.MIRROR.IMAGE_BEHIND"])).toEqual(["mirror-image-behind"]);
    expect(opticsGapsFor(["JV.RAY.RETRACES", "JV.MIRROR.IMAGE_NEAR_POLE", "JV.MIRROR.IMAGE_NEAR_POLE"])).toEqual(["mirror-image-near-pole"]);
    expect(opticsGapsFor(["JV.MIRROR.IMAGE_BEYOND_C", "JV.LENS.IMAGE_SAME_SIDE"])).toEqual([]);
    expect(opticsGapsFor([])).toEqual([]);
  });
  it("a kept note follows the notebook's own two-day rule and sends nothing anywhere", () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    addNotes(store, opticsGapsFor(["JV.MIRROR.IMAGE_BEHIND"]), new Date("2026-12-22T09:00:00Z"));
    expect(readNotes(store)).toHaveLength(1);
    recordCheck(store, "mirror-image-behind", true, new Date("2026-12-24T09:00:00Z"));
    expect(readNotes(store)[0].rightDays).toHaveLength(1);
    recordCheck(store, "mirror-image-behind", true, new Date("2026-12-26T09:00:00Z"));
    expect(readNotes(store)[0].rightDays).toHaveLength(2); // settled after correct answers on two different days
    expect(JSON.stringify(readNotes(store))).not.toMatch(/candle|mirror formula/); // ids and dates only: no words, nothing about the person
  });
});

describe("the re-check flag", () => {
  it("is off unless exactly true, and off when the guided tutor is off", () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
    expect(jarvisRecheckEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_JARVIS_RECHECK", "true");
    expect(jarvisRecheckEnabled()).toBe(true);
    vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "false");
    expect(jarvisRecheckEnabled()).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { activeNotes, addNotes, forget, forgetAll, readNotes, recordCheck } from "@/lib/jarvis/probe/notebook";
import { GAPS, QUESTIONS, twinFor } from "@/lib/jarvis/probe/light10";

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const d = (s: string) => new Date(`${s}T10:00:00Z`);

describe("Brownie's notebook", () => {
  it("keeps only the gap id and dates, and does not double a gap", () => {
    const s = mem();
    addNotes(s, ["light-sticks"], d("2026-12-03"));
    addNotes(s, ["light-sticks", "image-on-surface"], d("2026-12-04"));
    const n = readNotes(s);
    expect(n.map((x) => x.gap)).toEqual(["light-sticks", "image-on-surface"]);
    expect(Object.keys(n[0]).sort()).toEqual(["gap", "rightDays", "seen", "since"]);
  });
  it("settles a note only after right answers on two different days, and a wrong answer sets it back", () => {
    const s = mem();
    addNotes(s, ["light-sticks"], d("2026-12-03"));
    recordCheck(s, "light-sticks", true, d("2026-12-04"));
    recordCheck(s, "light-sticks", true, d("2026-12-04")); // same day: counts once
    expect(activeNotes(readNotes(s), d("2026-12-05"))).toHaveLength(1);
    recordCheck(s, "light-sticks", true, d("2026-12-06"));
    expect(activeNotes(readNotes(s), d("2026-12-06"))).toHaveLength(0);
    addNotes(s, ["light-sticks"], d("2026-12-07"));
    recordCheck(s, "light-sticks", false, d("2026-12-08"));
    expect(readNotes(s)[0].rightDays).toEqual([]);
  });
  it("fades after 45 days unseen", () => {
    const s = mem();
    addNotes(s, ["light-sticks"], d("2026-12-03"));
    expect(activeNotes(readNotes(s), d("2027-01-16"))).toHaveLength(1);
    expect(activeNotes(readNotes(s), d("2027-01-18"))).toHaveLength(0);
  });
  it("forgets one or all, and survives bad stored data", () => {
    const s = mem();
    addNotes(s, ["light-sticks", "image-on-surface"], d("2026-12-03"));
    forget(s, "light-sticks");
    expect(readNotes(s).map((x) => x.gap)).toEqual(["image-on-surface"]);
    forgetAll(s);
    expect(readNotes(s)).toEqual([]);
    s.setItem("yt_jarvis_notebook", "{not json");
    expect(readNotes(s)).toEqual([]);
  });
});

describe("twin questions", () => {
  it("every twin has one right option, and wrong options use known gaps", () => {
    for (const q of QUESTIONS) {
      expect(q.twin).toBeDefined();
      expect(q.twin!.options.filter((o) => !o.gap)).toHaveLength(1);
      for (const o of q.twin!.options) if (o.gap) expect(GAPS[o.gap]).toBeDefined();
    }
    expect(twinFor("light-straight-back")?.id).toBe("reflect2");
  });
});

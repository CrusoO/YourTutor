import { describe, expect, it } from "vitest";
import { addNotes, readNotes } from "@/lib/jarvis/probe/notebook";
import { daysUntilDue, dueNotes, isDue, isSorted, nextDueDay, recordSpacedCheck, sortedNotes, spacedActive, stepOf } from "@/lib/jarvis/probe/spacing";

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};
const d = (s: string) => new Date(`${s}T10:00:00Z`);

describe("spaced re-checks: 2 days, then 7, then 30", () => {
  it("is not due on the day it was noticed, and is due 2 days later", () => {
    const s = mem();
    addNotes(s, ["light-sticks"], d("2026-12-03"));
    const [n] = readNotes(s);
    expect(nextDueDay(n)).toBe("2026-12-05");
    expect(isDue(n, d("2026-12-03"))).toBe(false);
    expect(isDue(n, d("2026-12-04"))).toBe(false);
    expect(daysUntilDue(n, d("2026-12-04"))).toBe(1);
    expect(isDue(n, d("2026-12-05"))).toBe(true);
    expect(dueNotes(readNotes(s), d("2026-12-04"))).toHaveLength(0);
    expect(dueNotes(readNotes(s), d("2026-12-05"))).toHaveLength(1);
  });

  it("climbs 2, 7, 30 days from the last proper check, and is sorted after the third", () => {
    const s = mem();
    addNotes(s, ["light-sticks"], d("2026-12-03"));
    expect(recordSpacedCheck(s, "light-sticks", true, d("2026-12-05")).counted).toBe(true);
    expect(nextDueDay(readNotes(s)[0])).toBe("2026-12-12"); // 7 days after the 5th
    expect(recordSpacedCheck(s, "light-sticks", true, d("2026-12-12")).counted).toBe(true);
    expect(nextDueDay(readNotes(s)[0])).toBe("2027-01-11"); // 30 days after the 12th
    const last = recordSpacedCheck(s, "light-sticks", true, d("2027-01-11"));
    expect(last.counted).toBe(true);
    expect(last.sorted).toBe(true);
    expect(sortedNotes(readNotes(s))).toHaveLength(1);
    expect(spacedActive(readNotes(s), d("2027-01-12"))).toHaveLength(0);
  });

  it("a right answer before the check is due is practice and does not count", () => {
    const s = mem();
    addNotes(s, ["light-sticks"], d("2026-12-03"));
    const r = recordSpacedCheck(s, "light-sticks", true, d("2026-12-03")); // same afternoon
    expect(r.counted).toBe(false);
    expect(stepOf(readNotes(s)[0])).toBe(0);
    expect(nextDueDay(readNotes(s)[0])).toBe("2026-12-05"); // the date does not move
  });

  it("a wrong answer, even a practice one, sends it back to the 2-day step from that day", () => {
    const s = mem();
    addNotes(s, ["light-sticks"], d("2026-12-03"));
    recordSpacedCheck(s, "light-sticks", true, d("2026-12-05"));
    recordSpacedCheck(s, "light-sticks", true, d("2026-12-12"));
    expect(stepOf(readNotes(s)[0])).toBe(2);
    const r = recordSpacedCheck(s, "light-sticks", false, d("2026-12-20"));
    expect(r.counted).toBe(false);
    expect(stepOf(readNotes(s)[0])).toBe(0);
    expect(nextDueDay(readNotes(s)[0])).toBe("2026-12-22");
  });

  it("fades after 45 days unseen, and a sorted idea is never due again", () => {
    const s = mem();
    addNotes(s, ["light-sticks"], d("2026-12-03"));
    expect(spacedActive(readNotes(s), d("2027-01-16"))).toHaveLength(1);
    expect(spacedActive(readNotes(s), d("2027-01-18"))).toHaveLength(0);
    const sorted = { gap: "x", since: "2026-12-01", seen: "2027-01-11", rightDays: ["2026-12-03", "2026-12-10", "2027-01-11"] };
    expect(isSorted(sorted)).toBe(true);
    expect(dueNotes([sorted], d("2027-03-01"))).toHaveLength(0);
  });

  it("keeps only the same fields as before: no new data is stored", () => {
    const s = mem();
    addNotes(s, ["light-sticks"], d("2026-12-03"));
    recordSpacedCheck(s, "light-sticks", true, d("2026-12-05"));
    expect(Object.keys(readNotes(s)[0]).sort()).toEqual(["gap", "rightDays", "seen", "since"]);
  });

  it("ignores a gap that is not in the notebook", () => {
    const s = mem();
    const r = recordSpacedCheck(s, "nope", true, d("2026-12-05"));
    expect(r.counted).toBe(false);
    expect(readNotes(s)).toEqual([]);
  });
});

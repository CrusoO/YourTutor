import { describe, expect, it } from "vitest";
import { activeNotice, NOTICE_ORDER } from "@/lib/jarvis/ui/notices";

const none = { local: false, converse: false, live: false, neural: false, mic: false };

describe("one notice at a time", () => {
  it("shows nothing when nothing is pending", () => {
    expect(activeNotice(none)).toBeNull();
  });

  it("keeps the existing order of priority: local, converse, live, neural, mic", () => {
    expect(NOTICE_ORDER).toEqual(["local", "converse", "live", "neural", "mic"]);
  });

  it("with several pending it picks the first in that order, and the next one only after it is answered", () => {
    const all = { local: true, converse: true, live: true, neural: true, mic: true };
    const seen: string[] = [];
    const cur = { ...all };
    for (let i = 0; i < 5; i++) {
      const n = activeNotice(cur)!;
      seen.push(n);
      cur[n] = false; // answered
    }
    expect(seen).toEqual(["local", "converse", "live", "neural", "mic"]);
    expect(activeNotice(cur)).toBeNull();
  });

  it("a later notice is not shown while an earlier one is pending", () => {
    expect(activeNotice({ ...none, live: true, neural: true })).toBe("live");
    expect(activeNotice({ ...none, neural: true, mic: true })).toBe("neural");
  });
});

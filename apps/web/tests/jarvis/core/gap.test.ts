import { describe, expect, it } from "vitest";
import { KNOWN_TOPIC_IDS, findGap, isUndrawn, statusRank } from "@/lib/jarvis/scene/coverage";

describe("findGap: a question about a topic we have not drawn yet, read on the device", () => {
  it("finds the topic from plain words and phrases, in any case", () => {
    expect(findGap("how does a nephron work")?.topicId).toBe("bio.excretion.nephron");
    expect(findGap("What is the NEPHRON?")?.name).toBe("the nephron and urine formation");
    expect(findGap("explain the stages of mitosis")?.topicId).toBe("bio.division.mitosis");
    expect(findGap("why does a concave mirror form a real image")?.topicId).toBe("phy.optics.mirrors");
    expect(findGap("what is young's experiment")?.topicId).toBe("phy.waves.double-slit");
  });

  it("does not match half a word, and does not match topics we have drawn or things that are not topics", () => {
    expect(findGap("a brainstorm about weekend plans")).toBeNull(); // "brain" inside "brainstorm"
    expect(findGap("how does the heart work")).toBeNull(); // drawn (checked)
    expect(findGap("how does a plant cell work")).toBeNull(); // drawn
    expect(findGap("why is the sky blue")).toBeNull();
    expect(findGap("")).toBeNull();
    expect(findGap("   ")).toBeNull();
    expect(findGap(undefined as unknown as string)).toBeNull();
  });

  it("the topic with the most matching words wins, and the same text gives the same answer every time", () => {
    const q = "difference between mitosis and meiosis, with crossing over and gametes";
    expect(findGap(q)?.topicId).toBe("bio.division.meiosis"); // three meiosis words against one for mitosis
    expect(findGap(q)).toEqual(findGap(q));
  });

  it("only knows ids from the list, and treats only undrawn rows as gaps", () => {
    expect(KNOWN_TOPIC_IDS.has("bio.excretion.nephron")).toBe(true);
    expect(KNOWN_TOPIC_IDS.has("made.up")).toBe(false);
    expect(isUndrawn({ status: "queued" })).toBe(true);
    expect(isUndrawn({ status: "building" })).toBe(false);
    expect(isUndrawn({ status: "checked" })).toBe(false);
    expect(statusRank("published")).toBeGreaterThan(statusRank("reviewed"));
  });
});

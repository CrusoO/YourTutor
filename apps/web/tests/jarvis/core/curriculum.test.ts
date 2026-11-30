import { describe, expect, it } from "vitest";
import { FAMILIES } from "@/lib/jarvis/families";
import { routeText } from "@/lib/jarvis/router";
import { uiCopy } from "@/lib/jarvis/copy.ui.en";
import { matchSubject, matchTopic, SUBJECTS, TOPICS, subjectById } from "@/lib/jarvis/ui/curriculum";

describe("matchSubject", () => {
  it.each([
    ["maths", "maths"],
    ["I want to learn physics", "physics"],
    ["science please", "physics"],
    ["chemistry", "chemistry"],
    ["biology", "biology"],
  ])("reads %s", (text, id) => expect(matchSubject(text)).toBe(id));
  it("ignores a real problem and anything unrelated", () => {
    expect(matchSubject("A car goes 150 km in 3 hours. What is its speed in science class today?")).toBeNull();
    expect(matchSubject("hello")).toBeNull();
    expect(matchSubject("")).toBeNull();
  });
});

describe("matchTopic", () => {
  it.each([
    ["light", "light"],
    ["I want to learn about mirrors", "light"],
    ["electricity", "electricity"],
    ["speed", "motion"],
    ["newton's laws", "force"],
    ["algebra", "equations"],
  ])("reads %s", (text, id) => expect(matchTopic(text)?.id).toBe(id));
  it("stays inside the subject when given", () => {
    expect(matchTopic("light", "maths")).toBeNull();
    expect(matchTopic("light", "physics")?.id).toBe("light");
  });
  it("does not take a long problem for a topic", () => {
    expect(matchTopic("A candle is 30 cm in front of a concave mirror with focal length 10 cm. Where does the image form?")).toBeNull();
  });
});

describe("the plans only promise what the tutor can teach", () => {
  const rc = { screen: () => "ok" as const, families: FAMILIES };
  it("every plan step is a real problem the tutor reads without missing numbers", async () => {
    for (const t of TOPICS) {
      if (t.scene) {
        expect(t.plan, t.id).toEqual([]);
        continue;
      }
      expect(t.plan.length).toBeGreaterThan(0);
      for (const step of t.plan) {
        const text = uiCopy[step.seedKey];
        expect(text, step.seedKey).toBeTruthy();
        const r = await routeText(text, rc);
        expect(r.kind, `${t.id}/${step.id}: ${text}`).toBe("solve");
        expect(r.problem?.missing, `${t.id}/${step.id}`).toEqual([]);
      }
    }
  });
  it("only ready subjects have topics", () => {
    for (const s of SUBJECTS) expect(s.ready ? s.topics.length > 0 : s.topics.length === 0).toBe(true);
    expect(subjectById("physics")?.topics).toContain("light");
  });
});

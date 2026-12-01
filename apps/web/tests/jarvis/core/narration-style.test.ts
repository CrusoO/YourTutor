import { describe, expect, it } from "vitest";
import { copy } from "@/lib/jarvis/copy";
import { SCENES } from "@/lib/jarvis/scene/library";
import { EAR_LIMITS, earProblems } from "@/lib/jarvis/ui/ear-style";

/** Everything Brownie says in an authored lesson is written for the ear: short, plain, speakable. */
describe("ear-writing rules", () => {
  it("catches each kind of problem, so the rules are not vacuous", () => {
    expect(earProblems("It is simply a muscle.")).toContain('uses "simply"');
    expect(earProblems("You just add them.").join()).toMatch(/just/);
    expect(earProblems("Just inside is the cell membrane.")).toEqual([]); // a place, not a put-down
    expect(earProblems("Look at the **heart**.").join()).toMatch(/cannot be spoken/);
    expect(earProblems("- first\n- second").join()).toMatch(/cannot be spoken/);
    expect(earProblems("Great question. Here it is.").join()).toMatch(/stock phrase/);
    expect(earProblems("That is how it works. Want me to explain more?").join()).toMatch(/dead end/);
    expect(earProblems("One. Two. Three. Four. Five.").join()).toMatch(/5 sentences/);
    expect(earProblems(Array.from({ length: EAR_LIMITS.sentenceWords + 1 }, () => "word").join(" ") + ".").join()).toMatch(/sentence of/);
    expect(earProblems("")).toEqual(["is empty"]);
    expect(earProblems("The heart pumps blood round your body. It beats about seventy times a minute.")).toEqual([]);
  });

  it("holds for every line of every authored lesson", () => {
    const problems: string[] = [];
    let lines = 0;
    for (const s of SCENES)
      for (const [i, b] of s.beats.entries()) {
        lines++;
        for (const p of earProblems(copy(b.say))) problems.push(`${s.id} beat ${i + 1} ${p}`);
      }
    expect(lines).toBeGreaterThan(100);
    expect(problems, problems.join("\n")).toEqual([]);
  });
});

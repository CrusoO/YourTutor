import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HI_DRAFT, HI_UNIT_ID, hiSources, hiUnitLines } from "@/lib/jarvis/signoff/hi-unit";
import { fingerprint, stampOf } from "@/lib/jarvis/signoff/unit";

/** Writes the Hindi reviewer's sheet. Skipped unless HI_SHEET_OUT names a file. */
const OUT = process.env.HI_SHEET_OUT;

describe("the Hindi review sheet", () => {
  it.skipIf(!OUT)("is written for a native Hindi reader", async () => {
    const lines = hiUnitLines();
    const stamp = stampOf((await fingerprint(lines))!);
    const sources = hiSources();
    const groups = [...new Set(sources.map((s) => s.group))];
    const boxes = lines.filter((l) => l.review).length;
    const body = groups
      .map((g) => {
        const rows = sources
          .filter((s) => s.group === g)
          .map((s) => {
            const review = lines.find((l) => l.label === s.id)!.review;
            const tick = review ? "\n  - Verdict: [ ] OK   [ ] Change it to: ______________________" : "";
            return `- (${s.id})\n  - English: ${s.en}\n  - Hindi draft: ${HI_DRAFT[s.id]}${tick}`;
          });
        return `## ${g}\n\n${rows.join("\n")}\n`;
      })
      .join("\n");
    const head = `# Review sheet (Hindi draft): solving linear equations

**For:** a native Hindi reader who also teaches maths (Class 8 to 10 level).
**Status:** DRAFT, **written by an AI model and never reviewed by a person.** It is not in the app and must not be shown to any learner until a person approves it. Brownie never marks machine-written Hindi as approved.
**Version stamp:** \`${stamp}\` (a fingerprint of every English and Hindi line below; if either changes, this review must be redone). Id: \`${HI_UNIT_ID}\`.

## First, five questions about the whole draft (please answer before the lines)
1. **Hindi or Hinglish?** This draft is Hindi in Devanagari. Many learners speak and read a mix of Hindi and English maths words. Would your students prefer the mixed form (for example "dono sides", "equation", "bracket")? Which words should stay in English?
   Answer: ______________________________________________
2. **Maths words.** The draft uses: समीकरण (equation), पद (term), कोष्ठक (bracket), अज्ञात (unknown), भाग देना (divide), पलटना (undo). Are these the words your class uses? What do they say instead?
   Answer: ______________________________________________
3. **"You".** The draft uses "aap" (आप) throughout, and avoids a gendered "I am stuck" for the learner. Is the register right: warm, not stiff, not childish?
   Answer: ______________________________________________
4. **Sentence-end mark.** The draft uses the Hindi full stop (।) after sentences, and keeps the letter x and numbers as written. Is that right for your classes?
   Answer: ______________________________________________
5. **The English itself.** Two lines (the slip about "moving a term across the equals sign" and the worked answer for 5x - 3 = 2x + 9) teach moving a term across, which the project's own wording rule says not to teach (it prefers "do the same to both sides"). They are translated faithfully here. Please say if you would rather they were reworded in both languages.
   Answer: ______________________________________________

## How to review (about ${Math.round(boxes / 2.5)} minutes: ${boxes} lines to check)
1. Read the English, then the Hindi, as a student who is stuck.
2. Tick **OK** if the meaning is the same, the maths is right, the words are natural, and the tone is kind.
3. Otherwise tick **Change it** and write the better Hindi.
4. Watch for: a wrong maths word, a stiff or textbook-only phrase, a line that sounds like a translation, a line that blames the learner, a gendered form.
5. Words in {curly brackets} are filled in by the app (a number or an equation). Keep them exactly as they are.
6. At the end, write your name, your school or role, and the date.

`;
    const tail = `
## Sign-off

Reviewer name: ______________________   School or role: ______________________   Date: ____________

[ ] I answered the five questions at the top.
[ ] I went through every line. Where I ticked OK, the Hindi is fit to show a student.
`;
    writeFileSync(OUT!, head + body + tail, "utf8");
    expect(stamp).toMatch(/^[0-9a-f]{16}$/);
  });
});

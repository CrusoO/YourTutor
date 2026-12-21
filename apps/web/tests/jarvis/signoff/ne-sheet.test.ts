import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NE_DRAFT, NE_UNIT_ID, neSources, neUnitLines } from "@/lib/jarvis/signoff/ne-unit";
import { fingerprint, stampOf } from "@/lib/jarvis/signoff/unit";

/** Writes the Nepali reviewer's sheet. Skipped unless NE_SHEET_OUT names a file. */
const OUT = process.env.NE_SHEET_OUT;

describe("the Nepali review sheet", () => {
  it.skipIf(!OUT)("is written for a native Nepali reader", async () => {
    const lines = neUnitLines();
    const stamp = stampOf((await fingerprint(lines))!);
    const sources = neSources();
    const groups = [...new Set(sources.map((s) => s.group))];
    const boxes = lines.filter((l) => l.review).length;
    const body = groups
      .map((g) => {
        const rows = sources
          .filter((s) => s.group === g)
          .map((s) => {
            const review = lines.find((l) => l.label === s.id)!.review;
            const tick = review ? "\n  - Verdict: [ ] OK   [ ] Change it to: ______________________" : "";
            return `- (${s.id})\n  - English: ${s.en}\n  - Nepali draft: ${NE_DRAFT[s.id]}${tick}`;
          });
        return `## ${g}\n\n${rows.join("\n")}\n`;
      })
      .join("\n");
    const head = `# Review sheet (Nepali draft): solving linear equations

**For:** a native Nepali reader who also teaches maths (Class 8 to 10 level).
**Status:** DRAFT, **written by an AI model and never reviewed by a person.** It is not in the app and must not be shown to any learner until a person approves it. Brownie never marks machine-written Nepali as approved.
**Version stamp:** \`${stamp}\` (a fingerprint of every English and Nepali line below; if either changes, this review must be redone). Id: \`${NE_UNIT_ID}\`.

## First, six questions about the whole draft (please answer before the lines)
1. **Nepali or mixed?** This draft is Nepali in Devanagari. Many learners say maths words in English ("equation", "bracket"). Would your students prefer the mixed form? Which words should stay in English?
   Answer: ______________________________________________
2. **Maths words.** The draft uses: समीकरण (equation), पद (term), कोष्ठक (bracket), अज्ञात (unknown), भाग गर्नु (divide), गुणन गर्नु (multiply), उल्टाउनु (undo). Are these the words your class uses? What do they say instead?
   Answer: ______________________________________________
3. **"You".** The draft uses the polite "tapai" (तपाईं) throughout, and avoids a gendered "I am stuck" for the learner. Is the register right: warm, not stiff, not childish? Would "timi" (तिमी) suit younger learners better?
   Answer: ______________________________________________
4. **Numbers and marks.** The draft keeps the letter x and ASCII digits (1, 2, 3) as written, and ends sentences with the full stop (।). Would your students expect Nepali digits (१, २, ३) or a different mark?
   Answer: ______________________________________________
5. **Syllabus.** Brownie teaches from the CBSE order. Learners in Nepal follow the national curriculum, where equations may come in a different order or with different words. Does anything here not match what a Nepali class is taught?
   Answer: ______________________________________________
6. **Anything else.** Is there a line, a word or a way of teaching that you would change, or something a student would need that is missing?
   Answer: ______________________________________________

## How to review (about ${Math.round(boxes / 2.5)} minutes: ${boxes} lines to check)
1. Read the English, then the Nepali, as a student who is stuck.
2. Tick **OK** if the meaning is the same, the maths is right, the words are natural, and the tone is kind.
3. Otherwise tick **Change it** and write the better Nepali.
4. Watch for: a wrong maths word, a stiff or textbook-only phrase, a line that sounds like Hindi or like a translation, a line that blames the learner, a gendered form.
5. Words in {curly brackets} are filled in by the app (a number or an equation). Keep them exactly as they are.
6. At the end, write your name, your school or role, and the date.

`;
    const tail = `
## Sign-off

Reviewer name: ______________________   School or role: ______________________   Date: ____________

[ ] I answered the six questions at the top.
[ ] I went through every line. Where I ticked OK, the Nepali is fit to show a student.
`;
    writeFileSync(OUT!, head + body + tail, "utf8");
    expect(stamp).toMatch(/^[0-9a-f]{16}$/);
  });
});

import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { NE_OPTICS_UNIT_ID, neOpticsUnitLines } from "@/lib/jarvis/signoff/ne-optics-unit";
import { fingerprint, stampOf } from "@/lib/jarvis/signoff/unit";

/** Writes the Nepali reviewer's sheet for the optics unit. Skipped unless NE_OPTICS_SHEET_OUT names a file. */
const OUT = process.env.NE_OPTICS_SHEET_OUT;

describe("the Nepali optics review sheet", () => {
  it.skipIf(!OUT)("is written for a native Nepali reader who teaches physics", async () => {
    const lines = neOpticsUnitLines();
    const stamp = stampOf((await fingerprint(lines))!);
    const groups = [...new Set(lines.map((l) => l.group))];
    const boxes = lines.filter((l) => l.review).length;
    const body = groups
      .map((group) => {
        const rows = lines
          .filter((l) => l.group === group)
          .map((l) => {
            const [en, ne] = l.text.split("\u0001");
            const tick = l.review ? "\n  - Verdict: [ ] OK   [ ] Change it to: ______________________" : "";
            return `- (${l.label})\n  - English: ${en}\n  - Nepali draft: ${ne}${tick}`;
          });
        const n = lines.filter((l) => l.group === group && l.review).length;
        return `## ${group}  (${n} to check)\n\n${rows.join("\n")}\n`;
      })
      .join("\n");
    const head = `# Review sheet (Nepali draft): mirrors and lenses

**For:** a native Nepali reader who teaches physics (Class 10 level: reflection and refraction).
**Status:** DRAFT, **written by an AI model and never reviewed by a person.** It is not in the app and must not be shown to any learner until a person approves it. Brownie never marks machine-written Nepali as approved.
**Version stamp:** \`${stamp}\` (a fingerprint of every English and Nepali line below; if either changes, this review must be redone). Id: \`${NE_OPTICS_UNIT_ID}\`.
**Note:** the English side of this unit is also waiting for a physics teacher (its own stamp, \`2244ac838169eca6\`). Please flag any English line you think is wrong as well.

## First, six questions about the whole draft (please answer before the lines)
1. **Sign convention.** Brownie writes 1/f = 1/u + 1/v, treats a real image as a positive distance and a virtual one as negative, and gives magnification as m = -v/u ("real is positive"). Many textbooks use the new Cartesian convention instead. **Which does your class use?** If it is the Cartesian one, what should Brownie say?
   Answer: ______________________________________________
2. **Physics words.** The draft uses: अवतल / उत्तल (concave / convex), दर्पण (mirror), लेन्स (lens), फोकस दूरी (focal length), प्रतिबिम्ब (image), वस्तु (object), वास्तविक / आभासी (real / virtual), सिधा / उल्टो (upright / inverted), आवर्धन (magnification), समानान्तर (parallel), ध्रुव (pole), अक्ष (axis). Are these the words your class uses? What do they say instead?
   Answer: ______________________________________________
3. **Nepali or mixed?** Many learners say "focus", "image" or "lens" in English. Which words should stay in English?
   Answer: ______________________________________________
4. **"You" and numbers.** The draft uses the polite "tapai" (तपाईं), ASCII digits and the letters f, u, v, P, F, C, O as written, and "cm" as the unit. Is that right for your classes?
   Answer: ______________________________________________
5. **Syllabus.** Does a Nepali class meet this topic in this order and at this depth, or does anything here not match what is taught?
   Answer: ______________________________________________
6. **Anything else.** A line, a word or a way of teaching you would change, or something a student would need that is missing?
   Answer: ______________________________________________

## How to review (about ${Math.round(boxes / 2.5)} minutes: ${boxes} lines to check)
1. Read the English, then the Nepali, as a student who is stuck.
2. Tick **OK** if the meaning is the same, the physics is right, the words are natural, and the tone is kind.
3. Otherwise tick **Change it** and write the better Nepali.
4. Watch for: a wrong physics word, a stiff or textbook-only phrase, a line that sounds like Hindi or a translation, a line that blames the learner, a gendered form.
5. Words in {curly brackets} are filled in by the app (a number or a distance). Keep them exactly as they are.
6. Lines marked "Sample problem" or "answer checked" are for context. Lines without a Verdict were boxed once already above.
7. At the end, write your name, your school or role, and the date.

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

import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fingerprint, stampOf } from "@/lib/jarvis/signoff/unit";
import { OPTICS_UNIT_ID, opticsUnitLines } from "@/lib/jarvis/signoff/optics-unit";

/**
 * Writes the science teacher's review sheet for the mirrors-and-lenses unit, from the same lines the app would check, so the sheet and the
 * stamp cannot drift apart. Skipped unless OPTICS_SHEET_OUT names a file: `OPTICS_SHEET_OUT=<path> npx vitest run tests/jarvis/signoff/optics-sheet.test.ts`.
 */
const OUT = process.env.OPTICS_SHEET_OUT;

describe("the optics review sheet", () => {
  it.skipIf(!OUT)("is written for a teacher", async () => {
    const lines = opticsUnitLines();
    const stamp = stampOf((await fingerprint(lines))!);
    const groups = [...new Set(lines.map((l) => l.group))];
    const boxes = lines.filter((l) => l.review).length;
    const body = groups
      .map((group) => {
        const rows = lines
          .filter((l) => l.group === group)
          .map((l) => {
            const tick = l.review ? "\n  - Verdict: [ ] OK   [ ] Change it to: ______________________" : "";
            return `- (${l.label}) ${l.text}${tick}`;
          });
        const n = lines.filter((l) => l.group === group && l.review).length;
        return `## ${group}  (${n} to check)\n\n${rows.join("\n")}\n`;
      })
      .join("\n");
    const head = `# Review sheet: mirrors and lenses

**For:** a science teacher (Class 10 level, light: reflection and refraction) checking what Brownie says.
**Status:** DRAFT. Nobody has reviewed this yet. It must not be shown to learners as "Reviewed by a teacher" until a teacher has gone through it and signed.
**Version stamp:** \`${stamp}\` (a fingerprint of every line below; if any line changes, the stamp changes and the review must be redone). Unit id: \`${OPTICS_UNIT_ID}\`.

## First, three questions about the whole unit (please answer before the lines)

1. **Sign convention.** Brownie writes the formula as 1/f = 1/u + 1/v, treats a real image as a positive distance and a virtual image as negative, and gives magnification as m = -v/u. That is the "real is positive" convention. The new Cartesian sign convention used in many Indian textbooks writes it differently (for example 1/v - 1/u = 1/f for a lens, with m = v/u, and f negative for a concave mirror). **Which does your class use?** If it is the Cartesian one, will Brownie's version confuse your students, and what should it say instead?
   Answer: ______________________________________________
2. **Level.** Is the wording right for a student who has just met this topic? Anything a Class 10 student could not follow?
   Answer: ______________________________________________
3. **Scope.** Is anything missing that a student would need before moving on (for example the rule for a ray through the focus, or refraction through glass)? Brownie teaches only the parallel ray and the ray through the centre or pole.
   Answer: ______________________________________________

## How to review (about ${Math.round(boxes / 3.5)} minutes: ${boxes} lines to check. You may do it in two sittings, groups A, B, E, F then C, D.)
1. Read each line as if you were a student who is stuck.
2. Tick **OK** if the physics is right, the words are clear, and the tone is kind and not condescending.
3. Otherwise tick **Change it** and write the better wording.
4. Watch for: a wrong rule, a ray described wrongly, a name that blames the child, a word a Class 10 student has not met, and the sign convention (question 1).
5. Lines without a box repeat a wording you have already seen, with different numbers, or show the sample problem. Read them for context.
6. At the end, write your name, your school or role, and the date.

Every image position, size and sign in the worked examples was already checked by an exact calculation program (the formula in both directions and the sign of the result). You are checking the teaching, not the arithmetic.

`;
    const tail = `
## Sign-off

Reviewer name: ______________________   School or role: ______________________   Date: ____________

[ ] I answered the three questions at the top.
[ ] I went through every line. Where I ticked OK, the line is fit to show a student.
[ ] I understand this sheet covers English only. Hindi is reviewed separately.
`;
    writeFileSync(OUT!, head + body + tail, "utf8");
    expect(stamp).toMatch(/^[0-9a-f]{16}$/);
  });
});

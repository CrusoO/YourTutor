import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { copy } from "@/lib/jarvis/copy";
import { fingerprint, stampOf, unitLines, UNIT_ID } from "@/lib/jarvis/signoff/unit";

/**
 * Writes the teacher's review sheet for the unit, from the same lines the app checks, so the sheet and the stamp cannot drift apart.
 * Skipped unless REVIEW_SHEET_OUT names a file: `REVIEW_SHEET_OUT=<path> npx vitest run tests/jarvis/signoff/sheet.test.ts`.
 */
const OUT = process.env.REVIEW_SHEET_OUT;

describe("the review sheet", () => {
  it.skipIf(!OUT)("is written for a teacher", async () => {
    const lines = unitLines();
    const stamp = stampOf((await fingerprint(lines))!);
    const groups = [...new Set(lines.map((l) => l.group))];
    const body = groups
      .map((group) => {
        const rows = lines
          .filter((l) => l.group === group)
          .map((l) => {
            const shown = l.label.includes(".opt.") ? `Answer ${l.text.split("|")[0]}: ${l.text.split("|")[1] === "RIGHT" ? "the RIGHT answer" : `wrong, tied to the slip "${l.text.split("|")[1]}"`}` : l.text;
            const tick = l.review ? "\n  - Verdict: [ ] OK   [ ] Change it to: ______________________" : "";
            return `- (${l.label}) ${shown}${tick}`;
          });
        return `## ${group}\n\n${rows.join("\n")}\n`;
      })
      .join("\n");
    const head = `# Review sheet: solving linear equations

**For:** a maths teacher (Class 8 to 10 level) checking what Brownie says.
**Status:** DRAFT. Nobody has reviewed this yet. It must not be shown to learners as "Reviewed by a teacher" until a teacher has gone through it and signed.
**Version stamp:** \`${stamp}\` (a fingerprint of every line below; if any line changes, the stamp changes and the review must be redone). Unit id: \`${UNIT_ID}\`.

## How to review (about 30 to 45 minutes)
1. Read each line as if you were a student who is stuck.
2. Tick **OK** if the maths is right, the words are clear, and the tone is kind and not condescending.
3. Otherwise tick **Change it** and write the better wording.
4. Watch for: a wrong rule, a hint that gives the answer away, a slip named in a way that blames the child, anything a Class 8 student could not follow.
5. At the end, write your name, your school or role, and the date.

The answers in every worked example were already checked by an exact calculation program. You are checking the teaching, not the arithmetic.
After a slip, Brownie says: "${copy({ key: "ui.level.wrong", params: { fix: "<the fix of that slip>" } })}"

`;
    const tail = `
## Sign-off

Reviewer name: ______________________   School or role: ______________________   Date: ____________

[ ] I went through every line. Where I ticked OK, the line is fit to show a student.
[ ] I understand this sheet covers English only. Hindi is reviewed separately.
`;
    writeFileSync(OUT!, head + body + tail, "utf8");
    expect(stamp).toMatch(/^[0-9a-f]{16}$/);
  });
});

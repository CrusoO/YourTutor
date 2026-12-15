/**
 * Reads a short message typed in the middle of a lesson, when the learner is not answering but asking for help:
 * "i dont get it", "explain simpler", "why?", "help", "i give up". Pure; the text never leaves the caller.
 * A message with a number in it, or a long one, is never read as help: it may be a new problem.
 */
export type HelpIntent = "confused" | "hint" | "stuck";

const CONFUSED =
  /\b(?:(?:i\s*)?(?:do\s*n[o']?t|dont|did\s*n[o']?t|didnt|can\s*n[o']?t|cant)\s*(?:really\s*)?(?:get|understand|follow|see)|confus\w*|not\s+clear|unclear|too\s+(?:hard|fast|difficult)|explain\s+(?:it\s+)?(?:simpl\w+|again|slow\w*|more|easier|better)|simpl(?:er|e)|slow(?:er|ly)?|make\s+it\s+(?:easy|easier|simple)|what\s+do\s+you\s+mean|what\s+does\s+that\s+mean|say\s+(?:it\s+)?again|repeat)\b/;
const WHY = /^(?:why|how|what|huh|eh|hmm+)\s*[?!.]*$/;
const HINT = /\b(?:hint|clue|nudge|help(?:\s+me)?)\b/;
const STUCK = /\b(?:i\s*(?:am|m|'m)\s+stuck|stuck|give\s*up|i\s*give\s*up|no\s+idea|idk|show\s+me\s+the\s+answer|tell\s+me\s+the\s+answer)\b/;

export function helpIntent(raw: string): HelpIntent | null {
  const t = raw.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim();
  if (!t || /\d/.test(t) || t.split(" ").length > 9) return null;
  if (STUCK.test(t)) return "stuck";
  if (HINT.test(t)) return "hint";
  if (CONFUSED.test(t) || WHY.test(t)) return "confused";
  return null;
}

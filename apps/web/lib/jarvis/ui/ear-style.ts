/**
 * Rules for words Brownie says aloud, from the voice-agent research (the "write for the ear" rules every vendor guide shares and the Clicky
 * persona prompt spells out): short sentences, a few of them, plain words, no marks that cannot be spoken, no fillers, no dead-end yes/no
 * endings. This is a checker for authored narration; it changes nothing at run time. A line passes when `earProblems` returns nothing.
 */
export const EAR_LIMITS = { sentenceWords: 30, beatWords: 45, beatSentences: 4 } as const;

const FILLERS = /\b(let me check|one moment|great question|good question|certainly|sure thing|absolutely|of course)\b/i;
/** "just" is allowed where it means a place or a time ("just inside", "just now"); anywhere else it quietly talks down. */
const JUST_OK = /\bjust\s+(inside|outside|above|below|before|after|now|then|behind|beyond|under|over|next|around)\b/gi;
const YES_NO_END = /\b(want me to|would you like|do you want|shall i|should i|can i)\b[^.?!]*\?\s*$/i;

const sentencesOf = (t: string): string[] => t.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
const wordsOf = (t: string): number => t.split(/\s+/).filter(Boolean).length;

export function earProblems(text: string): string[] {
  const out: string[] = [];
  const t = text.trim();
  if (!t) return ["is empty"];
  if (/\bsimply\b/i.test(t)) out.push('uses "simply"');
  if (/\bjust\b/i.test(t.replace(JUST_OK, ""))) out.push('uses "just" in a way that talks down');
  if (/[*_#`>|~]|^\s*[-•]\s|\n\s*[-•]\s/.test(t)) out.push("has a mark that cannot be spoken (list, markdown or symbol)");
  if (FILLERS.test(t)) out.push("starts or fills with a stock phrase");
  if (YES_NO_END.test(t)) out.push("ends on a yes or no question, which is a dead end");
  const ss = sentencesOf(t);
  if (ss.length > EAR_LIMITS.beatSentences) out.push(`has ${ss.length} sentences (the most is ${EAR_LIMITS.beatSentences})`);
  const long = ss.find((s) => wordsOf(s) > EAR_LIMITS.sentenceWords);
  if (long) out.push(`has a sentence of ${wordsOf(long)} words (the most is ${EAR_LIMITS.sentenceWords})`);
  if (wordsOf(t) > EAR_LIMITS.beatWords) out.push(`is ${wordsOf(t)} words (the most is ${EAR_LIMITS.beatWords})`);
  return out;
}

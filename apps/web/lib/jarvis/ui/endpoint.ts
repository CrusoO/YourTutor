/**
 * How long to wait after someone stops talking before the message is sent. One fixed pause is wrong both ways: it cuts off a person who is
 * still thinking ("the answer is... um... forty-two") and it makes a plain "yes" or "zoom in" feel slow. So the wait depends on how finished
 * the words sound. Pure, on the device, and only a heuristic: the speech engine reports no tone and often no punctuation.
 *
 * The English words below are plain function words and fillers. The Hindi words are a DRAFT for review by a Hindi speaker, not validated
 * against recordings.
 */
import { screenCommand } from "./commands";

export const BEAT = {
  command: 650, // a short command or a one-word answer: act quickly
  finished: 950, // ends like a finished sentence
  normal: 1300,
  dangling: 2300, // ends on a word that wants another word, or on a filler: they are still going
} as const;

const DANGLING_EN =
  /\b(?:and|but|or|so|because|if|then|the|a|an|to|of|in|on|at|for|with|about|that|which|is|are|was|were|am|um|uh|umm|er|erm|hmm|like|also|my|your|from|into|how|what|why|when|where|who|do|does|can|could|would|should|i|we|it|its|this)$/i;
// DRAFT: for review by a Hindi speaker.
const DANGLING_HI = /(?:और|लेकिन|कि|तो|से|का|की|के|में|पर|को|जो|क्योंकि|या|मतलब|यानी)$/;

export function pauseBeat(text: string): number {
  const t = text.trim();
  if (!t) return BEAT.normal;
  if (screenCommand(t)) return BEAT.command;
  const words = t.split(/\s+/).length;
  if (/[.?!।]$/.test(t)) return BEAT.finished;
  if (DANGLING_EN.test(t) || DANGLING_HI.test(t)) return BEAT.dangling;
  if (words <= 2) return BEAT.command; // "yes", "hint please", "I see"
  return BEAT.normal;
}

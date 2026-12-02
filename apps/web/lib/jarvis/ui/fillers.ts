/**
 * The small human sounds a person makes while thinking ("hmm, good one, let me think"), so the moment between a question and its answer
 * does not feel like waiting for a machine. They are spoken, in the same voice as everything else, while the answer is being worked
 * out in parallel, and only if the answer is not already there (see FILLER_DELAY_MS). They add nothing to the screen.
 *
 * The English lines are authored. The Hindi lines are a DRAFT written for review by a Hindi speaker: they are not machine-translated
 * and not approved, and they avoid anything that gives Brownie a grammatical gender. Each line is short and is spoken once, then cached
 * as audio, so the cost of all of them together is a few hundred characters.
 */
/** Wait this long for the answer before filling the silence: a quick answer should not be preceded by a thinking sound. */
export const FILLER_DELAY_MS = 800;

/** A very short message ("yes", "ok", "hint") gets its answer without a thinking sound, as a person would answer it. */
export function wantsFiller(learnerSaid: string): boolean {
  return learnerSaid.trim().split(/\s+/).filter(Boolean).length >= 4;
}

const EN = ["Hmm, good one. Let me think.", "Okay, give me a second.", "Mm, let me think how to put this.", "Right, let me think about that.", "Hmm, interesting. One moment."];
const EN_LOST = ["That's okay, we'll take it slowly. One moment.", "Hmm, let me find a simple way in."];

// DRAFT: for review by a Hindi speaker.
const HI = ["हम्म, अच्छा सवाल है। ज़रा सोचने दो।", "ठीक है, एक पल दो।", "हम्म, एक मिनट, सोचने दो।", "अच्छा, ज़रा देखते हैं।"];
const HI_LOST = ["कोई बात नहीं, धीरे-धीरे समझते हैं। एक पल।", "हम्म, इसे आसान तरीके से देखते हैं।"];

// A learner who says it is hard or that they are lost gets a gentler opening. Read on the device; nothing is sent.
const LOST = /\b(hard|difficult|confus\w*|lost|stuck|struggl\w*|(?:do not|don t|dont|don't|cannot|can t|cant|can't) (?:get|understand|follow))\b|कठिन|मुश्किल|समझ नहीं|उलझ/i;

export interface Filler {
  text: string;
  index: number;
}

/** A line to say while thinking. It is never the same as the last one (`last` is its index, or -1), and it fits what the learner said. */
export function pickFiller(language: string, learnerSaid: string, last: number, random: () => number = Math.random): Filler {
  const hindi = language.toLowerCase().startsWith("hi");
  const lost = LOST.test(learnerSaid);
  const pool = lost ? (hindi ? HI_LOST : EN_LOST) : hindi ? HI : EN;
  // `last` indexes the pool it came from; when the pool changes (lost vs not) a repeat of the same text is still avoided below
  let index = Math.min(pool.length - 1, Math.floor(random() * pool.length));
  if (pool.length > 1 && index === last) index = (index + 1) % pool.length;
  return { text: pool[index], index };
}

export const ALL_FILLERS = { en: [...EN, ...EN_LOST], hi: [...HI, ...HI_LOST] } as const;

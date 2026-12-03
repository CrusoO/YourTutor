/**
 * Getting the words right when someone speaks. The browser's recogniser returns several guesses for each phrase, each with a confidence.
 * Taking only the first is what makes "make it still" come out as "make it steel": the right words are often the second guess. Here
 * the guesses are re-ranked using what is on screen (part names, picture titles, button labels, the commands Brownie understands), so a
 * word that matches the page is preferred when the engine is nearly as sure of it. Pure and on the device; nothing is sent anywhere.
 */
export interface Alt {
  text: string;
  confidence: number;
}

/** How much one matching word is worth, in confidence points. Small: it breaks near ties, it does not overrule a sure engine. */
const WORD_BONUS = 0.05;
const MAX_MATCHES = 2; // at most 0.10 in all: enough to settle a near tie, never to overrule an engine that is sure

const wordsOf = (s: string): string[] =>
  s
    .toLowerCase()
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);

/** The words that are worth listening for, from any number of labels. */
export function hintWords(...labels: Array<string | undefined | null>): Set<string> {
  const out = new Set<string>();
  for (const l of labels) if (l) for (const w of wordsOf(l)) out.add(w);
  return out;
}

/**
 * Whether what the microphone heard is really Brownie's own voice coming back (a speaker next to the mic, a room echo). An echo repeats a
 * long run of her exact words in order, so that is what is looked for: a learner who only reuses her terms ("what is the pulmonary
 * artery") is never mistaken for it. A short phrase is never judged, so "yes" and "zoom in" always get through.
 */
export function isEcho(heard: string, recentlySaid: readonly string[]): boolean {
  const all = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const h = all(heard);
  if (h.length < 5) return false;
  const said = recentlySaid.map(all).filter((s) => s.length);
  let longest = 0;
  for (const s of said) {
    for (let i = 0; i < h.length; i++) {
      for (let j = 0; j < s.length; j++) {
        let k = 0;
        while (i + k < h.length && j + k < s.length && h[i + k] === s[j + k]) k++;
        if (k > longest) longest = k;
      }
    }
  }
  return longest >= 4 && longest / h.length >= 0.6;
}

/**
 * While Brownie is speaking, the mic can hear her own voice from the speakers. A speech engine writes that down with small mistakes, so
 * this is looser than isEcho: if most of the words heard are words she has just said, it is her. Used only while she is speaking.
 */
export function isEchoLoose(heard: string, recentlySaid: readonly string[]): boolean {
  const all = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  const h = all(heard);
  if (!h.length) return true;
  const said = new Set(recentlySaid.flatMap(all));
  if (!said.size) return false;
  return h.filter((w) => said.has(w)).length / h.length >= 0.6;
}

/** Words that mean "stop, I want to say something", which always interrupt even if she happened to say the same word. */
const INTERRUPT = /^(?:stop|wait|hold on|hang on|pause|one (?:sec|second|moment|minute)|just a (?:sec|second|moment|minute)|excuse me|sorry|listen|रुको|रुकिए|ठहरो|सुनो)(?![\p{L}])/iu;
export const isInterrupt = (heard: string): boolean => INTERRUPT.test(heard.trim());

/** The guess to use: the one with the best confidence, plus a small bonus for each word the page knows (at most three). */
export function pickBestAlternative(alts: readonly Alt[], hints: ReadonlySet<string>): string {
  let best = "";
  let bestScore = -Infinity;
  for (const a of alts) {
    const text = a.text.trim();
    if (!text) continue;
    const matches = hints.size ? Math.min(MAX_MATCHES, new Set(wordsOf(text).filter((w) => hints.has(w))).size) : 0;
    const score = (Number.isFinite(a.confidence) ? a.confidence : 0) + WORD_BONUS * matches;
    if (score > bestScore) {
      best = text;
      bestScore = score;
    }
  }
  return best;
}

/**
 * The language tag the recogniser is given. A bare "en" makes the browser assume US English, which mishears Indian English and
 * accents; "en-IN" is trained on them. A tag that already has a region is kept as it is.
 */
const REGION: Record<string, string> = {
  en: "en-IN",
  hi: "hi-IN",
  ne: "ne-NP",
  bn: "bn-IN",
  ta: "ta-IN",
  te: "te-IN",
  mr: "mr-IN",
  gu: "gu-IN",
  kn: "kn-IN",
  ml: "ml-IN",
  pa: "pa-IN",
};

export function speechLang(locale: string): string {
  const l = (locale || "en").trim();
  if (l.includes("-")) return l;
  return REGION[l.toLowerCase()] ?? l;
}

/**
 * Making the browser's voice sound less robotic, with no cost and nothing sent anywhere:
 *  1. choose the best installed voice (neural and "natural" voices sound far better than the old default),
 *  2. say text the way people say it ("30 centimetres", not "30 cm"; "one over v", not "1/v"),
 *  3. split into sentences so Brownie breathes between them and starts talking sooner.
 */

import { speakSymbols } from "./lexicon";

type VoiceLike = { name: string; lang: string; localService?: boolean; default?: boolean };

/** Higher is better. Reads only the voice's name, language and where it runs. */
export function voiceScore(v: VoiceLike, lang: string): number {
  const want = lang.toLowerCase();
  const have = v.lang.toLowerCase().replace("_", "-");
  const wantBase = want.split("-")[0];
  if (have.split("-")[0] !== wantBase) return -1000; // never speak English text in another language's voice
  let s = 0;
  if (have === want) s += 20; // exact region first (en-IN for an Indian learner, if the browser has it)
  const n = v.name.toLowerCase();
  if (/natural|neural|online/.test(n)) s += 60; // Edge "Natural" and other neural voices
  if (/premium|enhanced/.test(n)) s += 45; // macOS and iOS upgraded voices
  if (/google/.test(n)) s += 35; // Chrome's network voices
  if (/siri/.test(n)) s += 30;
  if (/\b(aria|jenny|sonia|neerja|ava|samantha|libby|emma|swara|madhur|sara)\b/.test(n)) s += 15; // known friendly voices
  if (/desktop|espeak|festival|robot|compact/.test(n)) s -= 40; // older, flatter engines
  if (v.localService === false) s += 8; // network voices are usually neural
  if (v.default) s += 2;
  return s;
}

/** The best voice for the language, or null to let the browser decide. */
export function pickVoice<T extends VoiceLike>(voices: readonly T[], lang: string): T | null {
  let best: T | null = null;
  let bestScore = -Infinity;
  for (const v of voices) {
    const sc = voiceScore(v, lang);
    if (sc > bestScore) {
      best = v;
      bestScore = sc;
    }
  }
  return best && bestScore > -1000 ? best : null;
}

const UNITS: Array<[RegExp, string]> = [
  [/(\d)\s*m\/s\^?2\b/g, "$1 metres per second squared"],
  [/(\d)\s*m\/s2\b/g, "$1 metres per second squared"],
  [/(\d)\s*m\/s\b/g, "$1 metres per second"],
  [/(\d)\s*km\/h\b/g, "$1 kilometres per hour"],
  [/(\d)\s*km\b/g, "$1 kilometres"],
  [/(\d)\s*cm\b/g, "$1 centimetres"],
  [/(\d)\s*mm\b/g, "$1 millimetres"],
  [/(\d)\s*kg\b/g, "$1 kilograms"],
  [/(\d)\s*(?:ohms?|Ω)/g, "$1 ohms"],
  [/(\d)\s*V\b/g, "$1 volts"],
  [/(\d)\s*A\b/g, "$1 amps"],
  [/(\d)\s*N\b/g, "$1 newtons"],
  [/(\d)\s*J\b/g, "$1 joules"],
  [/(\d)\s*W\b/g, "$1 watts"],
  [/(\d)\s*°\s*C\b/g, "$1 degrees Celsius"],
  [/(\d)\s*°/g, "$1 degrees"],
  [/(\d)\s*m\b/g, "$1 metres"],
  [/(\d)\s*s\b/g, "$1 seconds"],
];

/** Text as it should be spoken. The screen text is never changed; only what the voice receives. */
export function speakable(text: string): string {
  let t = text;
  t = t.replace(/[*_`#>]+/g, " "); // markdown marks
  t = t.replace(/\p{Extended_Pictographic}/gu, " "); // emoji
  t = t.replace(/\s×\s*10\^(-?\d+)/g, " times ten to the $1");
  t = speakSymbols(t); // formulas, ions, fractions, powers, Greek letters and signs
  t = t.replace(/\b1\/(\w)\b/g, "one over $1");
  for (const [re, to] of UNITS) t = t.replace(re, to);
  t = t.replace(/\s=\s/g, " equals ").replace(/\s\+\s/g, " plus ").replace(/(\w)\s-\s(\w)/g, "$1 minus $2");
  return t.replace(/\s+/g, " ").trim();
}

/** Sentences, kept short enough to start quickly. Very short fragments stay with the next one so Brownie does not stutter. */
export function sentences(text: string): string[] {
  const raw = text.split(/(?<=[.!?…])\s+/).map((s) => s.trim()).filter(Boolean);
  const out: string[] = [];
  for (const s of raw) {
    const last = out[out.length - 1];
    if (last && last.length < 14) out[out.length - 1] = `${last} ${s}`;
    else out.push(s);
  }
  return out.length ? out : [text.trim()];
}

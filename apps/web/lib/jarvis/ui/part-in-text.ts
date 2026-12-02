/**
 * Which part of the open picture a short typed message is about ("what are protons", "tell me about the aorta"). Pure and on the
 * device: the words are matched against the part names the picture already has, so asking about a part works exactly like tapping it,
 * and nothing is sent anywhere. A message that names no part, or two equally, returns null and goes on to the usual routing.
 */
export interface PartRef {
  id: string;
  label: string;
}

const MAX_WORDS = 9;
const tokens = (s: string): string[] =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.replace(/s$/, "")); // plural and singular are the same word

export function partInText(text: string, parts: readonly PartRef[]): string | null {
  const said = tokens(text);
  if (!said.length || said.length > MAX_WORDS) return null;
  const has = (w: string) => said.includes(w);
  const phrase = (words: string[]) => words.length > 0 && said.some((_, i) => words.every((w, k) => said[i + k] === w));
  let best: { id: string; score: number } | null = null;
  let tie = false;
  for (const p of parts) {
    const words = tokens(p.label);
    let score = 0;
    if (phrase(words)) score = 2 * words.length; // the whole name: "electron shell"
    else score = words.filter((w) => w.length > 3 && has(w)).length; // a word of it: "shell"
    if (!score) continue;
    if (!best || score > best.score) {
      best = { id: p.id, score };
      tie = false;
    } else if (score === best.score) tie = true;
  }
  return best && !tie ? best.id : null;
}

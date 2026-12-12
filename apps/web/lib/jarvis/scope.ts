/**
 * Does a typed question belong to the learner's class? This mirrors apps/api/app/ask/scope.py and runs on the device
 * against a word table fetched with a GET (no typed text is sent). It only ever says "off_syllabus" when it can read
 * the words and none of them is a topic of the class; anything it cannot read is "unknown".
 */
export type ScopeTable = {
  words: Record<string, [string, string, number][]>;
  generic: string[];
  spread: number;
  min_word?: number;
  /** Text that looks like a problem, or names a feeling, is never called off topic. */
  mathy?: string;
  feeling?: string[];
};
export type ScopeVerdict = { kind: "in_syllabus" | "maybe" | "off_syllabus" | "unknown"; chapter?: string };
export type ScopeFn = (text: string) => ScopeVerdict;

const WORD = /[\p{L}\p{M}\p{N}_']+/gu;

function stem(word: string, min: number): string {
  for (const suffix of ["ies", "es", "s"]) {
    if (word.endsWith(suffix) && word.length - suffix.length >= min) return word.slice(0, -suffix.length) + (suffix === "ies" ? "y" : "");
  }
  return word;
}

export function scopeFromTable(table: ScopeTable): ScopeFn {
  const generic = new Set(table.generic);
  const min = table.min_word ?? 3;
  const mathy = table.mathy ? new RegExp(table.mathy, "i") : null;
  const feeling = new Set(table.feeling ?? []);
  const empty = Object.keys(table.words).length === 0;
  return (text) => {
    if (empty) return { kind: "unknown" };
    if (mathy?.test(text) || (text.toLowerCase().match(WORD) ?? []).some((w) => feeling.has(w))) return { kind: "unknown" };
    const keys = new Set<string>();
    for (const raw of text.match(WORD) ?? []) {
      const w = raw.toLowerCase().replace(/('s|’s)$/, "");
      if (!/^[\x00-\x7f]+$/.test(w) || w.includes("'") || w.length < min || generic.has(w)) continue;
      const s = stem(w, min);
      if (!generic.has(s)) keys.add(s.length >= 7 ? s.slice(0, 6) : s);
    }
    if (keys.size === 0) return { kind: "unknown" };
    const votes = new Map<string, number>();
    const strong = new Map<string, number>();
    for (const k of keys) {
      const homes = table.words[k] ?? [];
      const rare = new Set(homes.map((h) => h[1])).size <= table.spread;
      for (const [subject, chapter, inTitle] of homes) {
        if (!inTitle && !rare) continue;
        const id = `${subject}\u0000${chapter}`;
        votes.set(id, (votes.get(id) ?? 0) + (inTitle ? 2 : 1));
        if (inTitle) strong.set(id, (strong.get(id) ?? 0) + 1);
      }
    }
    if (votes.size === 0) return { kind: "off_syllabus" };
    if (strong.size) {
      const best = [...strong.keys()].sort().reduce((a, b) => {
        const ka = [strong.get(a)!, votes.get(a)!];
        const kb = [strong.get(b)!, votes.get(b)!];
        return kb[0] > ka[0] || (kb[0] === ka[0] && kb[1] > ka[1]) ? b : a;
      });
      return { kind: "in_syllabus", chapter: best.split("\u0000")[1] };
    }
    return { kind: "maybe" };
  };
}

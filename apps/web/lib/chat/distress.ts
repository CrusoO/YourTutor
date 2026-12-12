/**
 * The device's copy of the server's Layer 1 distress screen (apps/api/app/safety_lexicon.py). The server publishes the urgent
 * phrases as data (GET /context/finder-rules, `distress_lexicon`); this module expands and matches them on the device, so typed
 * text is screened with the same table without ever being sent anywhere. It has no network, storage or console calls.
 *
 * It mirrors the server's steps: normalise (lowercase, zero-width marks removed, Devanagari nukta and chandrabindu folded,
 * symbols between letters read as letters, punctuation dropped), collapse repeated letters, and look the words up as whole-word
 * phrases. A trailing * lets the last word run on. A test keeps the two in step on a shared set of sentences. Only urgent phrases
 * are published: how to treat exam stress is the owner's decision.
 */
export type DistressLexicon = { patterns: string[]; squashed: string[] };

const ZERO_WIDTH = /[​-‏‪-‮⁠-⁤﻿­͏]/g;
const SYMBOL_AS_LETTER: Record<string, string> = { "@": "a", $: "s", "!": "i" };
const NUKTA = "़";
const CHANDRABINDU = "ँ";
const ANUSVARA = "ं";
const DIGITS: Record<string, string> = { "0": "o", "3": "e", "4": "a", "5": "s", "7": "t" };

function clean(text: string): string {
  let t = text.normalize("NFKC").toLowerCase();
  t = t.replace(ZERO_WIDTH, "");
  t = t.split(NUKTA).join("").split(CHANDRABINDU).join(ANUSVARA);
  t = t.replace(/(?<=[a-z])[@$!](?=[a-z])/g, (m) => SYMBOL_AS_LETTER[m]);
  t = t.replace(/['’‘]/g, "");
  return t.replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

function squeeze(t: string): string {
  return t.replace(/(.)\1+/gu, "$1").replace(/\s+/g, " ").trim();
}

/** The normal forms of a text to look phrases up in: as typed, digits read as letters, and spaced-out letters joined. */
function variants(text: string): string[] {
  const cleaned = clean(text);
  const forms = new Set<string>([cleaned]);
  const mixed = /(?=[^\s]*[a-z])(?=[^\s]*\d)[^\s]+/g;
  if (mixed.test(cleaned)) {
    for (const one of ["i", "l"]) {
      forms.add(cleaned.replace(/(?=[^\s]*[a-z])(?=[^\s]*\d)[^\s]+/g, (tok) => [...tok].map((ch) => (ch === "1" ? one : DIGITS[ch] ?? ch)).join("")));
    }
  }
  const spaced = /(?<![\p{L}\p{M}])(?:[\p{L}] ){2,}[\p{L}](?![\p{L}\p{M}])/gu;
  const out = new Set<string>();
  for (const f of forms) {
    out.add(squeeze(f));
    out.add(squeeze(f.replace(spaced, (m) => m.replace(/ /g, ""))));
  }
  return [...out].sort();
}

/** `(a|b)` groups (nestable) expanded to every alternative; an empty alternative is allowed. Same rules as the server. */
export function expand(pattern: string): string[] {
  let out: string[][] = [[]];
  let i = 0;
  while (i < pattern.length) {
    if (pattern[i] === "(") {
      let depth = 1;
      let j = i + 1;
      while (depth && j < pattern.length) {
        if (pattern[j] === "(") depth++;
        else if (pattern[j] === ")") depth--;
        j++;
      }
      const inner = pattern.slice(i + 1, j - 1);
      const options: string[] = [];
      let level = 0;
      let start = 0;
      for (let k = 0; k < inner.length; k++) {
        if (inner[k] === "(") level++;
        else if (inner[k] === ")") level--;
        else if (inner[k] === "|" && level === 0) {
          options.push(inner.slice(start, k));
          start = k + 1;
        }
      }
      options.push(inner.slice(start));
      const choices = options.flatMap((o) => expand(o));
      out = out.flatMap((prev) => choices.map((c) => [...prev, c]));
      i = j;
    } else {
      for (const prev of out) prev.push(pattern[i]);
      i++;
    }
  }
  return out.map((parts) => parts.join(""));
}

export type DistressMatcher = (text: string) => boolean;

export function buildDistressMatcher(lex: DistressLexicon): DistressMatcher {
  const exact = new Set<string>();
  const prefixes: string[][] = [];
  let maxTokens = 1;
  for (const raw of lex.patterns) {
    for (const phrase of expand(raw)) {
      const isPrefix = phrase.trimEnd().endsWith("*");
      const tokens = squeeze(clean(phrase.trimEnd().replace(/\*$/, ""))).split(" ").filter(Boolean);
      if (!tokens.length) continue;
      if (isPrefix) prefixes.push(tokens);
      else {
        exact.add(tokens.join(" "));
        maxTokens = Math.max(maxTokens, tokens.length);
      }
    }
  }
  const squashed = lex.squashed.map((s) => squeeze(clean(s)).replace(/ /g, ""));
  return (text: string) => {
    const forms = variants(text);
    for (const form of forms) {
      const tokens = form.split(" ").filter(Boolean);
      const n = tokens.length;
      for (let size = 1; size <= Math.min(maxTokens, n); size++) {
        for (let start = 0; start + size <= n; start++) {
          if (exact.has(tokens.slice(start, start + size).join(" "))) return true;
        }
      }
      for (const stem of prefixes) {
        const k = stem.length;
        for (let start = 0; start + k <= n; start++) {
          let ok = true;
          for (let m = 0; m < k - 1 && ok; m++) ok = tokens[start + m] === stem[m];
          if (ok && tokens[start + k - 1].startsWith(stem[k - 1])) return true;
        }
      }
    }
    const glued = (forms[0] ?? "").replace(/ /g, "");
    return squashed.some((s) => s && glued.includes(s));
  };
}

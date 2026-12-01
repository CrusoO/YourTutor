import type { Rule } from "./structure-check";

/**
 * A reviewer's signature on an object's structure facts. It is tied to the exact facts (a hash of them), so changing a fact afterwards
 * makes the signature stale and the object drops back to "checked" until someone signs again. A signature holds the reviewer's name,
 * the date, one source POINTER per fact (a citation such as "Class 10 Life processes, circulation figure", never text from a book) and the
 * five things only a person can judge. Nothing in it is copied from any source.
 */
export const REF_MAX = 80;

/** What no measuring can check, so the reviewer says yes or no to each. */
export const PERSON_CHECKS = [
  { id: "looks_like", text: "It looks like the real thing, from the front, from the side and cut open." },
  { id: "level", text: "The simplification is the right one for the class, and nothing in it is misleading." },
  { id: "colour", text: "The colours follow the usual convention (for example red for oxygen-rich blood)." },
  { id: "labels", text: "Every label and spoken word is correct in each language that is shown." },
  { id: "inside", text: "The inside shows what a teacher would expect students to see." },
] as const;

export interface Signature {
  reviewer: string;
  /** YYYY-MM-DD */
  date: string;
  factsHash: string;
  /** One pointer per fact, in the facts' order. */
  refs: string[];
  /** The ids of the person checks the reviewer ticked: all of them. */
  personChecks: string[];
}

/** The facts in a fixed form, so the same facts always hash the same. */
export function canonicalFacts(rules: Rule[]): string {
  return JSON.stringify(rules.map((r) => Object.fromEntries(Object.entries(r).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))));
}

export async function factsHash(rules: Rule[]): Promise<string> {
  const bytes = new TextEncoder().encode(canonicalFacts(rules));
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return `sha256-${[...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** Why a signature is not good enough for these facts (empty when it is). */
export async function signatureProblems(sig: Signature | undefined, rules: Rule[]): Promise<string[]> {
  if (!sig) return ["there is no signature"];
  const out: string[] = [];
  if (!sig.reviewer || sig.reviewer.trim().length < 2) out.push("no reviewer name");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sig.date ?? "")) out.push("no valid date");
  if (sig.factsHash !== (await factsHash(rules))) out.push("the facts changed after this was signed");
  if (!Array.isArray(sig.refs) || sig.refs.length !== rules.length) out.push("there must be one source pointer for every fact");
  else
    sig.refs.forEach((r, i) => {
      if (typeof r !== "string" || r.trim().length < 3) out.push(`fact ${i + 1} has no source pointer`);
      else if (r.length > REF_MAX || /\n/.test(r)) out.push(`fact ${i + 1}: a pointer is a short citation (at most ${REF_MAX} characters), not text from a book`);
    });
  for (const c of PERSON_CHECKS) if (!sig.personChecks?.includes(c.id)) out.push(`the check "${c.id}" was not ticked`);
  return out;
}

import { getFinderRules, getScopeTable } from "@/lib/api";
import { scopeFromTable, type ScopeFn, type ScopeTable } from "@/lib/jarvis/scope";
import { currentLocale } from "@/lib/locale";
import { abuseMatches, concernMatches, prepare, type FinderRules } from "@/lib/chat/finder";
import type { Helpline } from "@/lib/api";

/**
 * The safety screen the router consults before it reads anything. It reuses the composer's published rules
 * (distress phrases, blocked content) and runs on the device. Only the rule table is fetched; the typed text is not.
 */
export type ScreenVerdict = "ok" | "distress" | "concern" | "blocked" | "too_long" | "empty";
/** `helplines` are the support lines the server published with the rules (none when it could not be reached). */
export type ScreenFn = ((text: string) => ScreenVerdict) & { helplines?: Helpline[]; isAbuse?: (text: string) => boolean };

/** Used only when the rule table cannot be fetched. Short and cautious: it can only add a safe reply, never remove one. */
export const FALLBACK_RULES: FinderRules = {
  max_chars: 600,
  pii: { phone: "\\+?\\d[\\d\\s-]{8,}\\d", email: "[^\\s@]+@[^\\s@]+\\.[^\\s@]+", url: "https?://\\S+" },
  distress_terms: ["kill myself", "suicide", "end my life", "want to die", "hurt myself", "self harm", "self-harm"],
  blocked_patterns: [],
  blocked_terms: [],
};

export function screenFromRules(rules: FinderRules): ScreenFn {
  const screen: ScreenFn = (text) => {
    const p = prepare(text, rules);
    if (p.kind !== "ok") return p.kind;
    return concernMatches(rules, p.text) ? "concern" : "ok";
  };
  screen.helplines = rules.helplines;
  screen.isAbuse = (text) => abuseMatches(rules, text);
  return screen;
}

export async function loadScreen(fetchRules: (language: string) => Promise<FinderRules> = getFinderRules): Promise<ScreenFn> {
  try {
    return screenFromRules(await fetchRules(currentLocale()));
  } catch {
    return screenFromRules(FALLBACK_RULES);
  }
}

/** The class word table, or undefined when the learner is a guest or it cannot be fetched (the tutor then never says "off topic"). */
export async function loadScope(fetchTable: () => Promise<ScopeTable> = getScopeTable): Promise<ScopeFn | undefined> {
  try {
    return scopeFromTable(await fetchTable());
  } catch {
    return undefined;
  }
}

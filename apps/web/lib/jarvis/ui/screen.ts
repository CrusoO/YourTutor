import { getFinderRules, getScopeTable } from "@/lib/api";
import { scopeFromTable, type ScopeFn, type ScopeTable } from "@/lib/jarvis/scope";
import { currentLocale } from "@/lib/locale";
import { prepare, type FinderRules } from "@/lib/chat/finder";

/**
 * The safety screen the router consults before it reads anything. It reuses the composer's published rules
 * (distress phrases, blocked content) and runs on the device. Only the rule table is fetched; the typed text is not.
 */
export type ScreenVerdict = "ok" | "distress" | "blocked" | "too_long" | "empty";
export type ScreenFn = (text: string) => ScreenVerdict;

/** Used only when the rule table cannot be fetched. Short and cautious: it can only add a safe reply, never remove one. */
export const FALLBACK_RULES: FinderRules = {
  max_chars: 600,
  pii: { phone: "\\+?\\d[\\d\\s-]{8,}\\d", email: "[^\\s@]+@[^\\s@]+\\.[^\\s@]+", url: "https?://\\S+" },
  distress_terms: ["kill myself", "suicide", "end my life", "want to die", "hurt myself", "self harm", "self-harm"],
  blocked_patterns: [],
  blocked_terms: [],
};

export function screenFromRules(rules: FinderRules): ScreenFn {
  return (text) => {
    const p = prepare(text, rules);
    return p.kind === "ok" ? "ok" : p.kind;
  };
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

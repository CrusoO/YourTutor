import { authFetch, getFinderRules } from "@/lib/api";
import { jarvisModelEnabled } from "@/lib/flags";
import { currentLocale } from "@/lib/locale";
import { askCopy } from "./copy.ask.en";
import { helplinesOf } from "./helplines";
import type { AskFn, AskResult } from "./ask-types";

/**
 * Idea questions ("what is organic chemistry") answered by Brownie's model, ONLY after the learner taps "Ask Brownie".
 * It uses the chat's existing route, POST /explain/chat: the same consent, safety screen, budget and rate limits apply
 * on the server. The question is never logged or stored here and nothing calls this function except a tap handler.
 */

/** The server's own limit for one chat question (ChatIn.prompt). The finder's max_chars can only lower it. */
const SERVER_MAX_CHARS = 500;
const FALLBACK_MAX_CHARS = 600; // finder default when the rule table cannot be fetched

export function jarvisAskAvailable(): boolean {
  return jarvisModelEnabled();
}

/** Replace control characters (they never belong in a question) and tidy spaces. */
export function cleanQuestion(raw: string): string {
  let out = "";
  for (const ch of String(raw)) {
    const c = ch.codePointAt(0) ?? 0;
    out += c < 32 || (c >= 127 && c < 160) ? " " : ch;
  }
  return out.replace(/\s+/g, " ").trim();
}

async function questionLimit(): Promise<number> {
  let max = FALLBACK_MAX_CHARS;
  try {
    const rules = await getFinderRules(currentLocale()); // a GET: no learner text is sent
    if (rules && Number.isFinite(rules.max_chars) && rules.max_chars > 0) max = rules.max_chars;
  } catch {
    /* keep the default */
  }
  return Math.min(max, SERVER_MAX_CHARS);
}

function fromStatus(status: number): AskResult {
  if (status === 404) return { ok: false, reason: "disabled" };
  if (status === 401 || status === 403) return { ok: false, reason: "consent" };
  if (status === 429) return { ok: false, reason: "limit" };
  return { ok: false, reason: "error" };
}

function fromBody(body: unknown): AskResult {
  const b = (body ?? {}) as { kind?: string; text?: unknown; reason?: unknown; message?: unknown; helplines?: unknown };
  if (b.kind === "reply" && typeof b.text === "string" && b.text.trim()) {
    return { ok: true, text: b.text.trim(), label: askCopy["ask.label"] };
  }
  if (b.kind === "unavailable") {
    if (b.reason === "off") return { ok: false, reason: "disabled" };
    if (b.reason === "consent") return { ok: false, reason: "consent" };
    if (b.reason === "daily_limit" || b.reason === "rate_limit") return { ok: false, reason: "limit" };
  }
  if (b.kind === "distress" && typeof b.message === "string" && b.message.trim()) {
    const helplines = helplinesOf(b.helplines); // the server's own words and the lines they point to (also when chat is paused)
    return { ok: false, reason: "said", message: b.message, ...(helplines.length ? { helplines } : {}) };
  }
  return { ok: false, reason: "error" }; // refused, empty and the rest: no model text is shown
}

export const askBrownie: AskFn = async (question) => {
  if (!jarvisAskAvailable()) return { ok: false, reason: "disabled" };
  const cleaned = cleanQuestion(question);
  if (!cleaned) return { ok: false, reason: "error" };
  const prompt = cleaned.slice(0, await questionLimit());
  try {
    const response = await authFetch("/explain/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, language: currentLocale() === "hi" ? "hi" : "en", history: [] }),
    });
    if (!response.ok) return fromStatus(response.status);
    return fromBody(await response.json());
  } catch {
    return { ok: false, reason: "error" };
  }
};

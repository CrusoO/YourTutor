import { authFetch, type Helpline } from "@/lib/api";
import { jarvisModelEnabled } from "@/lib/flags";
import { currentLocale } from "@/lib/locale";
import { cleanQuestion } from "./ask";
import type { AnswerFn, AnswerResult, ReportFn } from "./answer-types";

/**
 * The answer lane (ADR 0006): a question the device cannot answer goes to Brownie's AI on our server, with no tap, for a learner who
 * signed up for it. The server checks every number again before it replies (the AnswerSpec), so what comes back is a nudge to show
 * first and an answer with steps to show on request.
 *
 * The question is sent only after the access check says this learner may use the lane: a guest is told to sign up and nothing is
 * posted. The question is never stored here or logged. `level` and `style` are optional hints for the prompt; nothing here keeps them.
 */

/** The server's own limit for one question (AnswerIn.prompt). */
const SERVER_MAX_CHARS = 500;

let accessOk = false; // remembered for this page only, and only a "yes"

/** Forget the remembered access (tests, and a sign-out). */
export function resetAnswerAccess(): void {
  accessOk = false;
}

export function answerAvailable(): boolean {
  return jarvisModelEnabled();
}

/** The helplines a distress or paused reply carries; anything that is not a complete entry is left out. */
function helplinesOf(value: unknown): Helpline[] {
  if (!Array.isArray(value)) return [];
  return value.filter((h): h is Helpline => !!h && typeof h === "object" && typeof (h as Helpline).id === "string" && typeof (h as Helpline).name === "string" && typeof (h as Helpline).number === "string");
}

function fromBody(body: unknown): AnswerResult {
  const b = (body ?? {}) as Record<string, unknown>;
  const fallbackText = (b.fallback as { text?: unknown } | undefined)?.text;
  const said = typeof fallbackText === "string" && fallbackText.trim() ? fallbackText.trim() : undefined;
  if (b.kind === "answer" && typeof b.nudge === "string" && typeof b.answer === "string") {
    const steps = Array.isArray(b.steps) ? (b.steps as { say?: unknown; value?: unknown; setup?: unknown }[]) : [];
    return {
      ok: true,
      data: {
        nudge: b.nudge.trim(),
        answer: b.answer.trim(),
        steps: steps.filter((s) => typeof s.say === "string" && s.say.trim()).map((s) => ({ say: String(s.say).trim(), value: typeof s.value === "string" ? s.value : null, setup: typeof s.setup === "string" && s.setup.trim() ? s.setup.trim() : null })),
        checkQuestion: typeof b.check_question === "string" && b.check_question.trim() ? b.check_question.trim() : null,
        followUps: Array.isArray(b.follow_ups) ? (b.follow_ups as unknown[]).filter((x): x is string => typeof x === "string" && !!x.trim()).slice(0, 3) : [],
        topic: typeof b.topic_guess === "string" && b.topic_guess.trim() ? b.topic_guess.trim() : null,
        unchecked: b.numbers_unchecked === true,
      },
    };
  }
  if (b.kind === "out_of_scope" && typeof b.message === "string") return { ok: false, reason: "scope", message: b.message };
  if ((b.kind === "distress" || b.kind === "refused") && typeof b.message === "string") {
    const helplines = helplinesOf(b.helplines); // the numbers the server's own words point to: never made up here
    return { ok: false, reason: "said", message: b.message, ...(helplines.length ? { helplines } : {}) };
  }
  if (b.kind === "unavailable") {
    if (b.reason === "off") return { ok: false, reason: "disabled" };
    if (b.reason === "consent") return { ok: false, reason: "agreement" };
    if (b.reason === "daily_limit") return { ok: false, reason: "limit", message: said };
  }
  return { ok: false, reason: "error", message: said };
}

async function access(): Promise<"ok" | "signup" | "agreement" | "disabled" | "error"> {
  if (accessOk) return "ok";
  try {
    const response = await authFetch("/explain/answer/access");
    if (!response.ok) return response.status === 404 ? "disabled" : response.status === 401 || response.status === 403 ? "signup" : "error";
    const body = (await response.json()) as { enabled?: boolean; allowed?: boolean; reason?: string | null };
    if (!body.enabled) return "disabled";
    if (!body.allowed) return body.reason === "consent" ? "agreement" : "signup"; // signed in without the AI item, or not signed up
    accessOk = true;
    return "ok";
  } catch {
    return "error";
  }
}

export const answerBrownie: AnswerFn = async (question, opts) => {
  if (!answerAvailable()) return { ok: false, reason: "disabled" };
  const cleaned = cleanQuestion(question);
  if (!cleaned) return { ok: false, reason: "error" };
  const gate = await access(); // no question is posted until the server says this learner may use the lane
  if (gate !== "ok") return { ok: false, reason: gate };
  try {
    const response = await authFetch("/explain/answer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: cleaned.slice(0, SERVER_MAX_CHARS),
        language: currentLocale() === "hi" ? "hi" : "en",
        ...(opts?.level ? { level: opts.level } : {}),
        ...(opts?.style ? { style: opts.style } : {}),
      }),
    });
    if (response.status === 404) return { ok: false, reason: "disabled" };
    if (response.status === 401 || response.status === 403) return { ok: false, reason: "signup" };
    if (response.status === 429) return { ok: false, reason: "limit" };
    if (!response.ok) return { ok: false, reason: "error" };
    return fromBody(await response.json());
  } catch {
    return { ok: false, reason: "error" };
  }
};

/** "Report a mistake": one reason code, nothing else. No question, no answer and no text is sent; the server stores a day and the code. */
export const reportMistake: ReportFn = async (reason) => {
  try {
    const response = await authFetch("/explain/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    return response.ok;
  } catch {
    return false;
  }
};

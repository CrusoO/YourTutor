import { guestFetch } from "./ui/session";
import type { Helpline } from "@/lib/api";
import { jarvisModelEnabled } from "@/lib/flags";
import { currentLocale } from "@/lib/locale";
import { cleanQuestion } from "./ask";
import { helplinesOf } from "./helplines";
import { sceneFromWire } from "./scene/wire";

/**
 * "Draw it for me": an idea question drawn as a small diagram by Brownie's model, ONLY after the learner taps the button.
 * It uses POST /explain/scene: the same consent, safety screen, budget and rate limits as the chat, plus its own server
 * switch. The question is never logged or stored here. The reply is checked again on the device before anything is drawn, and
 * the scene is always labelled as written by a model, because nothing checks its facts.
 */
export type DrawResult =
  | { ok: true; sceneId: string }
  | { ok: false; reason: "disabled" | "consent" | "limit" | "declined" | "error" }
  | { ok: false; reason: "said"; message: string; helplines?: Helpline[] }; // a distress or paused reply: the server's own words and the lines it sent

export type DrawFn = (question: string) => Promise<DrawResult>;

const SERVER_MAX_CHARS = 300; // the scene route's own question limit

function fromStatus(status: number): DrawResult {
  if (status === 404) return { ok: false, reason: "disabled" };
  if (status === 401 || status === 403) return { ok: false, reason: "consent" };
  if (status === 429) return { ok: false, reason: "limit" };
  return { ok: false, reason: "error" };
}

export function fromBody(body: unknown): DrawResult {
  const b = (body ?? {}) as { kind?: string; scene?: unknown; reason?: unknown; message?: unknown; helplines?: unknown };
  if (b.kind === "scene") {
    const scene = sceneFromWire(b.scene);
    return scene ? { ok: true, sceneId: scene.id } : { ok: false, reason: "error" };
  }
  if (b.kind === "out_of_scope" || b.kind === "refused") return { ok: false, reason: "declined" };
  if (b.kind === "unavailable") {
    if (b.reason === "off") return { ok: false, reason: "disabled" };
    if (b.reason === "consent") return { ok: false, reason: "consent" };
    if (b.reason === "daily_limit" || b.reason === "rate_limit") return { ok: false, reason: "limit" };
  }
  if (b.kind === "distress" && typeof b.message === "string" && b.message.trim()) {
    const helplines = helplinesOf(b.helplines);
    return { ok: false, reason: "said", message: b.message, ...(helplines.length ? { helplines } : {}) };
  }
  return { ok: false, reason: "error" }; // empty and the rest: nothing is drawn
}

export const drawBrownie: DrawFn = async (question) => {
  if (!jarvisModelEnabled()) return { ok: false, reason: "disabled" };
  const cleaned = cleanQuestion(question);
  if (!cleaned) return { ok: false, reason: "error" };
  try {
    const response = await guestFetch("/explain/scene", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: cleaned.slice(0, SERVER_MAX_CHARS), language: currentLocale() === "hi" ? "hi" : "en" }),
    });
    if (!response.ok) return fromStatus(response.status);
    return fromBody(await response.json());
  } catch {
    return { ok: false, reason: "error" };
  }
};

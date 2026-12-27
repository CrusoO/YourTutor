import { jarvisConverseEnabled } from "@/lib/flags";
import type { Helpline } from "@/lib/api";
import { currentLocale } from "@/lib/locale";
import { askCopy } from "./copy.ask.en";
import { helplinesOf } from "./helplines";
import { type ControlOp, isControlOp, isViewOp } from "./ui/controls";
import { guestFetch } from "./ui/session";

/**
 * A live spoken turn with Brownie's AI: what the learner said plus what is on their screen, answered with sentences to say
 * and actions to run (point at a part, open a picture, switch the stage, ask a short either-or question).
 *
 * It uses POST /explain/converse: the chat's consent, safety screen, daily budget and rate limits apply on the server. It is only
 * called after the learner has said yes to the one-time notice that their words go to Brownie's AI. The reply is checked on
 * the server AND again here against the screen it was sent for, so the page never acts on a part or picture that is not there.
 */
export type ConverseAction =
  | { t: "focus_part"; id: string; at?: number } // `at`: point while this sentence (from 0) is spoken
  | { t: "open_scene"; id: string }
  | { t: "stage"; mode: "picture" | "board" | "video" }
  | { t: "do"; op: ControlOp } // change the screen: one of a closed list of things the page already knows how to do
  | { t: "press"; id: string } // press a button that is on screen
  | { t: "ask_back"; options: string[] }
  | { t: "draw"; topic: string };

export interface Ref {
  id: string;
  label: string;
}

/** What the learner can see, built by the page from its own lists (never from typed text). */
export interface ScreenCtx {
  picture: Ref | null;
  parts: Ref[];
  tapped: string | null;
  stage: "none" | "picture" | "board" | "video";
  step: string | null;
  knownScenes: Ref[];
  /** Quick-reply buttons on screen that may be pressed for the learner. */
  buttons: Ref[];
  /** What the stage can show right now (exact: a stage not listed is never asked for). */
  stages: Array<"picture" | "board" | "video">;
  /** The page can draw a picture the learner asks for. */
  canDraw: boolean;
  /** The open picture's view (null when no picture is open). */
  spinning: boolean | null;
  labels: boolean | null;
  zoom: number | null;
}

export type ConverseResult =
  | { ok: true; intent: string; say: string[]; actions: ConverseAction[]; label: string }
  | { ok: false; reason: "disabled" | "consent" | "limit" | "declined" | "error" }
  | { ok: false; reason: "said"; message: string; helplines?: Helpline[] }; // a distress or paused reply: the server's own words and the lines it sent

export type ConverseFn = (utterance: string, ctx: ScreenCtx, history: { role: "user" | "assistant"; content: string }[]) => Promise<ConverseResult>;

const SERVER_MAX_CHARS = 500;
const STAGES = ["picture", "board", "video"] as const;

function fromStatus(status: number): ConverseResult {
  if (status === 404) return { ok: false, reason: "disabled" };
  if (status === 401 || status === 403) return { ok: false, reason: "consent" };
  if (status === 429) return { ok: false, reason: "limit" };
  return { ok: false, reason: "error" };
}

/** The actions that are valid for THIS screen. Anything else is dropped (the server already did this; the device does it again). */
export function checkActions(raw: unknown, ctx: ScreenCtx, sentences = 0): ConverseAction[] {
  if (!Array.isArray(raw)) return [];
  const parts = new Set(ctx.parts.map((p) => p.id));
  const scenes = new Set(ctx.knownScenes.map((s) => s.id));
  const out: ConverseAction[] = [];
  for (const a of raw.slice(0, 8)) {
    if (out.length === 4) break;
    if (!a || typeof a !== "object") continue;
    const x = a as Record<string, unknown>;
    if (x.t === "focus_part" && typeof x.id === "string" && parts.has(x.id)) {
      const at = typeof x.at === "number" && Number.isInteger(x.at) && x.at >= 0 && x.at < sentences ? x.at : undefined;
      out.push(at === undefined ? { t: "focus_part", id: x.id } : { t: "focus_part", id: x.id, at });
    }
    else if (x.t === "open_scene" && typeof x.id === "string" && scenes.has(x.id)) out.push({ t: "open_scene", id: x.id });
    else if (x.t === "stage" && (STAGES as readonly unknown[]).includes(x.mode) && ctx.stages.includes(x.mode as (typeof STAGES)[number])) out.push({ t: "stage", mode: x.mode as (typeof STAGES)[number] });
    else if (x.t === "do" && isControlOp(x.op)) {
      if (!(isViewOp(x.op) && !ctx.picture)) out.push({ t: "do", op: x.op }); // a picture control with no picture open has nothing to act on
    } else if (x.t === "press" && typeof x.id === "string" && ctx.buttons.some((b) => b.id === x.id)) out.push({ t: "press", id: x.id });
    else if (x.t === "ask_back" && Array.isArray(x.options)) {
      const options = x.options.filter((o): o is string => typeof o === "string" && o.trim().length > 0).map((o) => o.trim().slice(0, 40));
      if (options.length >= 2) out.push({ t: "ask_back", options: options.slice(0, 4) });
    } else if (x.t === "draw" && ctx.canDraw && typeof x.topic === "string" && x.topic.trim()) out.push({ t: "draw", topic: x.topic.trim().slice(0, 80) });
  }
  return out;
}

export function fromBody(body: unknown, ctx: ScreenCtx): ConverseResult {
  const b = (body ?? {}) as { kind?: string; intent?: unknown; say?: unknown; actions?: unknown; reason?: unknown; message?: unknown; helplines?: unknown };
  if (b.kind === "turn" && Array.isArray(b.say)) {
    const say = b.say.filter((s): s is string => typeof s === "string" && s.trim().length > 0).map((s) => s.trim());
    if (say.length) {
      return { ok: true, intent: typeof b.intent === "string" ? b.intent : "explain", say, actions: checkActions(b.actions, ctx, say.length), label: askCopy["ask.label"] };
    }
  }
  if (b.kind === "unavailable") {
    if (b.reason === "off") return { ok: false, reason: "disabled" };
    if (b.reason === "consent") return { ok: false, reason: "consent" };
    if (b.reason === "daily_limit" || b.reason === "rate_limit") return { ok: false, reason: "limit" };
  }
  if (b.kind === "refused") return { ok: false, reason: "declined" };
  if (b.kind === "distress" && typeof b.message === "string" && b.message.trim()) {
    const helplines = helplinesOf(b.helplines);
    return { ok: false, reason: "said", message: b.message, ...(helplines.length ? { helplines } : {}) };
  }
  return { ok: false, reason: "error" }; // empty and the rest: nothing is acted on
}

export const converseBrownie: ConverseFn = async (utterance, ctx, history) => {
  if (!jarvisConverseEnabled()) return { ok: false, reason: "disabled" };
  const prompt = String(utterance).replace(/\s+/g, " ").trim().slice(0, SERVER_MAX_CHARS);
  if (!prompt) return { ok: false, reason: "error" };
  try {
    // a visitor with no session (or a stale one) gets a fresh guest one once they have said yes to the AI notice
    const response = await guestFetch("/explain/converse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt,
        language: currentLocale() === "hi" ? "hi" : "en",
        history: history.slice(-8).map((m) => ({ role: m.role, content: m.content.slice(0, 1000) })),
        screen: {
          picture: ctx.picture,
          parts: ctx.parts.slice(0, 40),
          tapped: ctx.tapped,
          stage: ctx.stage,
          step: ctx.step,
          known_scenes: ctx.knownScenes.slice(0, 60),
          buttons: ctx.buttons.slice(0, 16),
          stages: ctx.stages,
          can_draw: ctx.canDraw,
          spinning: ctx.spinning,
          labels: ctx.labels,
          zoom: ctx.zoom,
        },
      }),
    });
    if (!response.ok) return fromStatus(response.status);
    return fromBody(await response.json(), ctx);
  } catch {
    return { ok: false, reason: "error" };
  }
};

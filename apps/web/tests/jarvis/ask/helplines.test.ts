import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askBrownie } from "@/lib/jarvis/ask";
import { fromBody as converseBody, type ScreenCtx } from "@/lib/jarvis/converse";
import { fromBody as drawBody } from "@/lib/jarvis/draw";

const line = { id: "mh1", kind: "mental_health", name: "Test Line", number: "00000", hours: "24x7", verified: true };
const distress = { kind: "distress", risk: "urgent", message: "Please call one of the helplines below.", helplines: [line, { id: 3 }, "x"] };
const paused = { kind: "distress", risk: "paused", message: "Chat is paused. Call a helpline below.", helplines: [line] };
const CTX = { picture: null, parts: [], tapped: null, stage: "picture", step: null, knownScenes: [], buttons: [], stages: ["picture"], spinning: false, labels: true, zoom: 1, canDraw: false } as unknown as ScreenCtx;

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("a distress or paused reply from the server carries its helplines", () => {
  it("ask (the chat route)", async () => {
    for (const [body, message] of [[distress, distress.message], [paused, paused.message]] as const) {
      vi.stubGlobal("fetch", vi.fn(async (url: string) => (String(url).includes("/finder-rules") ? json({ max_chars: 600 }) : json(body))));
      expect(await askBrownie("q")).toEqual({ ok: false, reason: "said", message, helplines: [line] });
    }
  });
  it("converse", () => {
    expect(converseBody(distress, CTX)).toEqual({ ok: false, reason: "said", message: distress.message, helplines: [line] });
    expect(converseBody(paused, CTX)).toEqual({ ok: false, reason: "said", message: paused.message, helplines: [line] });
  });
  it("draw", () => {
    expect(drawBody(distress)).toEqual({ ok: false, reason: "said", message: distress.message, helplines: [line] });
    expect(drawBody(paused)).toEqual({ ok: false, reason: "said", message: paused.message, helplines: [line] });
  });
  it("a distress reply with no words stays a plain error, and a refusal carries no lines", () => {
    expect(drawBody({ kind: "distress" })).toEqual({ ok: false, reason: "error" });
    expect(converseBody({ kind: "distress" }, CTX)).toEqual({ ok: false, reason: "error" });
    expect(converseBody({ kind: "refused" }, CTX)).toEqual({ ok: false, reason: "declined" });
  });
  it("a distress reply with no helpline entries still shows the server's words", () => {
    expect(drawBody({ kind: "distress", message: "You are not alone." })).toEqual({ ok: false, reason: "said", message: "You are not alone." });
  });
});

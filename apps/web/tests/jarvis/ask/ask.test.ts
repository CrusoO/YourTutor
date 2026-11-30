import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { askBrownie, cleanQuestion, jarvisAskAvailable } from "@/lib/jarvis/ask";
import { fakeAsk } from "@/lib/jarvis/askFake";
import { askCopy } from "@/lib/jarvis/copy.ask.en";
import { copyTables } from "@/lib/jarvis/copy";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let calls: { url: string; init: RequestInit }[];
function mockFetch(chat: () => Response | Promise<Response>, finder: unknown = { max_chars: 600 }) {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url: String(url), init });
      if (String(url).includes("/finder-rules")) return json(finder);
      return chat();
    }),
  );
}
const chatCalls = () => calls.filter((c) => c.url.includes("/explain/chat"));
const sentPrompt = () => JSON.parse(String(chatCalls()[0].init.body)).prompt as string;

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("flag gating and no auto call", () => {
  it("is available only when the model switch is exactly true and the master is on", () => {
    expect(jarvisAskAvailable()).toBe(true);
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "false");
    expect(jarvisAskAvailable()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
    vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "false");
    expect(jarvisAskAvailable()).toBe(false);
  });
  it("sends nothing when the switch is off", async () => {
    mockFetch(() => json({ kind: "reply", text: "x" }));
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "false");
    expect(await askBrownie("what is chemistry")).toEqual({ ok: false, reason: "disabled" });
    expect(calls).toHaveLength(0);
  });
  it("makes no request on an availability check", () => {
    mockFetch(() => json({}));
    jarvisAskAvailable();
    expect(calls).toHaveLength(0);
  });
});

describe("a good answer", () => {
  it("returns the text with the plain unchecked label", async () => {
    mockFetch(() => json({ kind: "reply", text: " Organic chemistry is about carbon. " }));
    const r = await askBrownie("what is organic chemistry");
    expect(r).toEqual({ ok: true, text: "Organic chemistry is about carbon.", label: askCopy["ask.label"] });
    expect(askCopy["ask.label"]).toMatch(/AI wrote this in words/);
    expect(askCopy["ask.label"]).toMatch(/did not check/);
  });
  it("calls the existing chat route with only the question, a language and empty history", async () => {
    mockFetch(() => json({ kind: "reply", text: "ok" }));
    await askBrownie("why is the sky blue");
    expect(chatCalls()).toHaveLength(1);
    const c = chatCalls()[0];
    expect(c.url).toMatch(/\/explain\/chat$/);
    expect(c.init.method).toBe("POST");
    expect(JSON.parse(String(c.init.body))).toEqual({ prompt: "why is the sky blue", language: "en", history: [] });
  });
});

describe("failure reasons", () => {
  it.each([
    [404, "disabled"],
    [403, "consent"],
    [401, "consent"],
    [429, "limit"],
    [500, "error"],
    [422, "error"],
  ])("HTTP %i -> %s", async (status, reason) => {
    mockFetch(() => json({ detail: "x" }, status));
    expect(await askBrownie("what is a cell")).toEqual({ ok: false, reason });
  });
  it.each([
    [{ kind: "unavailable", reason: "off" }, "disabled"],
    [{ kind: "unavailable", reason: "consent" }, "consent"],
    [{ kind: "unavailable", reason: "daily_limit" }, "limit"],
    [{ kind: "unavailable", reason: "no_key" }, "error"],
    [{ kind: "refused", message: "no" }, "error"],
    [{ kind: "distress", message: "x" }, "error"],
    [{ kind: "empty" }, "error"],
    [{ kind: "reply", text: "  " }, "error"],
  ])("body %j -> %s", async (body, reason) => {
    mockFetch(() => json(body));
    expect(await askBrownie("what is a cell")).toEqual({ ok: false, reason });
  });
  it("maps a network error to error", async () => {
    mockFetch(() => {
      throw new TypeError("network");
    });
    expect(await askBrownie("what is a cell")).toEqual({ ok: false, reason: "error" });
  });
});

describe("what leaves the device", () => {
  it("refuses an empty or control-only question without a request", async () => {
    mockFetch(() => json({ kind: "reply", text: "x" }));
    expect(await askBrownie("   ")).toEqual({ ok: false, reason: "error" });
    expect(await askBrownie("\u0000\u0007\n")).toEqual({ ok: false, reason: "error" });
    expect(calls).toHaveLength(0);
  });
  it("strips control characters", async () => {
    expect(cleanQuestion("a\u0000b\u0007c\td\n\ne\u007f")).toBe("a b c d e");
    mockFetch(() => json({ kind: "reply", text: "ok" }));
    await askBrownie("what\u0000 is\u0007 light\u007f");
    expect(sentPrompt()).toBe("what is light");
  });
  it("caps length at the finder max_chars", async () => {
    mockFetch(() => json({ kind: "reply", text: "ok" }), { max_chars: 40 });
    await askBrownie("a".repeat(300));
    expect(sentPrompt()).toHaveLength(40);
  });
  it("never sends more than the server accepts", async () => {
    mockFetch(() => json({ kind: "reply", text: "ok" }), { max_chars: 5000 });
    await askBrownie("a".repeat(900));
    expect(sentPrompt()).toHaveLength(500);
  });
  it("does not log the question", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    mockFetch(() => json({ detail: "x" }, 500));
    await askBrownie("my secret question");
    for (const s of spies) expect(s).not.toHaveBeenCalled();
    spies.forEach((s) => s.mockRestore());
  });
});

describe("fake and copy", () => {
  it("fake returns the configured result and records calls", async () => {
    const f = fakeAsk({ ok: false, reason: "limit" });
    expect(await f("q")).toEqual({ ok: false, reason: "limit" });
    expect(f.calls).toEqual(["q"]);
    expect((await fakeAsk()("q")).ok).toBe(true);
  });
  it("ask copy is merged into the shared table", () => {
    const t = copyTables();
    for (const k of Object.keys(askCopy)) expect(t[k]).toBe(askCopy[k]);
  });
});

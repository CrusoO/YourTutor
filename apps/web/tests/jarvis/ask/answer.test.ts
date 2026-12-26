import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerBrownie, reportMistake, resetAnswerAccess } from "@/lib/jarvis/answer";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

let calls: { url: string; init: RequestInit }[];
function mockFetch(handlers: { access?: () => Response; answer?: () => Response }) {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url: String(url), init });
      if (String(url).endsWith("/explain/report")) return json({ ok: true });
      if (String(url).includes("/explain/answer/access")) return (handlers.access ?? (() => json({ enabled: true, allowed: true })))();
      return (handlers.answer ?? (() => json({})))();
    }),
  );
}
const posts = () => calls.filter((c) => c.url.endsWith("/explain/answer"));

beforeEach(() => {
  resetAnswerAccess();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("answerBrownie", () => {
  it("makes no call at all when the switch is off", async () => {
    mockFetch({});
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "false");
    expect(await answerBrownie("why is the sky blue")).toEqual({ ok: false, reason: "disabled" });
    expect(calls).toHaveLength(0);
  });

  it("a guest: the access check says not allowed, the question is never posted", async () => {
    mockFetch({ access: () => json({ enabled: true, allowed: false }) });
    expect(await answerBrownie("why is the sky blue")).toEqual({ ok: false, reason: "signup" });
    expect(posts()).toHaveLength(0);
    expect(calls.every((c) => !String(c.init.body ?? "").includes("sky"))).toBe(true); // no text went out
  });

  it("a signed-up learner: posts the cleaned question and parses the checked answer", async () => {
    mockFetch({
      answer: () =>
        json({
          kind: "answer",
          nudge: "What do you notice?",
          answer: "The current is 3 A.",
          steps: [{ say: "Divide.", value: "3 A", setup: "12 V ÷ 4 ohm = 3 A" }],
          check_question: "What if the resistance doubles?",
          follow_ups: ["a", "b", "c", "d"],
          topic_guess: "ohm's law",
        }),
    });
    const out = await answerBrownie("  two 4 ohm   resistors \u0007 in series ");
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect(out.data.steps).toEqual([{ say: "Divide.", value: "3 A", setup: "12 V ÷ 4 ohm = 3 A" }]);
      expect(out.data.followUps).toHaveLength(3);
      expect(out.data.unchecked).toBe(false);
    }
    expect(JSON.parse(String(posts()[0].init.body))).toEqual({ prompt: "two 4 ohm resistors in series", language: "en" });
  });

  it("sends level and style only when given, and never stores them", async () => {
    mockFetch({ answer: () => json({ kind: "answer", nudge: "n", answer: "a", steps: [], follow_ups: [] }) });
    await answerBrownie("what is a mole", { level: "shaky", style: "simple" });
    expect(JSON.parse(String(posts()[0].init.body))).toMatchObject({ level: "shaky", style: "simple" });
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0);
  });

  it("maps the cap, the scope line and a refusal without losing the server's own words", async () => {
    mockFetch({ answer: () => json({ kind: "unavailable", reason: "daily_limit", fallback: { text: "You have asked a lot today." } }) });
    expect(await answerBrownie("q")).toEqual({ ok: false, reason: "limit", message: "You have asked a lot today." });
    mockFetch({ answer: () => json({ kind: "out_of_scope", message: "I help with school maths and science." }) });
    expect(await answerBrownie("q")).toEqual({ ok: false, reason: "scope", message: "I help with school maths and science." });
    mockFetch({ answer: () => json({ kind: "distress", message: "You are not alone.", helplines: [] }) });
    expect(await answerBrownie("q")).toEqual({ ok: false, reason: "said", message: "You are not alone." });
  });

  it("carries the helplines of a distress reply, and of a paused one, with the server's own words", async () => {
    const line = { id: "mh1", kind: "mental_health", name: "Test Line", number: "00000", hours: "24x7", verified: true };
    mockFetch({ answer: () => json({ kind: "distress", message: "Please call one of the helplines below.", helplines: [line, { id: 3 }, "x"] }) });
    expect(await answerBrownie("q")).toEqual({ ok: false, reason: "said", message: "Please call one of the helplines below.", helplines: [line] });
    mockFetch({ answer: () => json({ kind: "distress", risk: "paused", message: "Chat is paused. Call a helpline below.", helplines: [line] }) });
    expect(await answerBrownie("q")).toEqual({ ok: false, reason: "said", message: "Chat is paused. Call a helpline below.", helplines: [line] });
  });

  it("a refusal carries no helplines", async () => {
    mockFetch({ answer: () => json({ kind: "refused", message: "I cannot help with that." }) });
    expect(await answerBrownie("q")).toEqual({ ok: false, reason: "said", message: "I cannot help with that." });
  });

  it("remembers a yes for this page and does not check access again", async () => {
    mockFetch({ answer: () => json({ kind: "answer", nudge: "n", answer: "a", steps: [], follow_ups: [] }) });
    await answerBrownie("one");
    await answerBrownie("two");
    expect(calls.filter((c) => c.url.includes("/access"))).toHaveLength(1);
  });

  it("a network failure is an error, not a crash", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect(await answerBrownie("why is the sky blue")).toEqual({ ok: false, reason: "error" });
  });
});

describe("the access reasons", () => {
  it("a signed-in learner who has not accepted the AI item gets the agreement reason, not sign-up", async () => {
    mockFetch({ access: () => json({ enabled: true, allowed: false, reason: "consent" }) });
    expect(await answerBrownie("why is the sky blue")).toEqual({ ok: false, reason: "agreement" });
    expect(posts()).toHaveLength(0);
  });
  it("a guest gets the sign-up reason", async () => {
    mockFetch({ access: () => json({ enabled: true, allowed: false, reason: "guest" }) });
    expect(await answerBrownie("why is the sky blue")).toEqual({ ok: false, reason: "signup" });
  });
  it("a remembered yes is forgotten by resetAnswerAccess (sign-out), so the next learner is checked again", async () => {
    mockFetch({});
    await answerBrownie("why is the sky blue");
    await answerBrownie("what is a mole");
    expect(calls.filter((c) => c.url.includes("/answer/access"))).toHaveLength(1);
    resetAnswerAccess();
    await answerBrownie("what is a mole");
    expect(calls.filter((c) => c.url.includes("/answer/access"))).toHaveLength(2);
  });
});

describe("reportMistake", () => {
  it("posts one reason code and nothing else", async () => {
    mockFetch({});
    expect(await reportMistake("wrong_number")).toBe(true);
    const sent = calls.find((c) => c.url.endsWith("/explain/report"));
    expect(sent?.init.method).toBe("POST");
    expect(JSON.parse(String(sent?.init.body))).toEqual({ reason: "wrong_number" });
  });
  it("says false when the server cannot be reached or refuses", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({}, 500)));
    expect(await reportMistake("other")).toBe(false);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    expect(await reportMistake("other")).toBe(false);
  });
});

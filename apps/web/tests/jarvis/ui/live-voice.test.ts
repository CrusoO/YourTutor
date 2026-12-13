import { describe, expect, it, vi } from "vitest";
import { httpFetchAudio, LiveVoice, scrubForVoice, sentenceKey, type BudgetStore } from "@/lib/jarvis/ui/live-voice";
import { Speaker } from "@/lib/jarvis/ui/speech";
import type { ClipPlayer } from "@/lib/jarvis/ui/narration";

const memory = (): BudgetStore => {
  const m = new Map<string, string>();
  return { get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) };
};
const blob = () => new Blob(["x"]);
const make = (fetchAudio: (t: string, l: string, v?: "female" | "male") => Promise<Blob>, monthlyChars = 1000, store = memory()) =>
  new LiveVoice(fetchAudio, { monthlyChars, store, makeUrl: () => `blob:${Math.random()}`, now: () => new Date("2026-12-02T10:00:00Z") });

describe("scrubForVoice", () => {
  it("removes addresses, phone numbers and links but keeps the sentence", () => {
    expect(scrubForVoice("Write to me at a.b@x.com or call +91 98765 43210, see https://x.io/p now.")).toBe("Write to me at or call , see now.");
    expect(scrubForVoice("Current is 2 amperes.")).toBe("Current is 2 amperes.");
  });
  it("is empty for a sentence that was only personal details", () => {
    expect(scrubForVoice("a@b.com")).toBe("");
  });
});

describe("LiveVoice", () => {
  it("pays for a sentence once and reuses it", async () => {
    const fetchAudio = vi.fn(async () => blob());
    const v = make(fetchAudio);
    const a = await v.url("Good try.", "en");
    const b = await v.url("Good try.", "en");
    expect(a).toBe(b);
    expect(fetchAudio).toHaveBeenCalledTimes(1);
    expect(v.used()).toBe("Good try.".length);
  });
  it("joins two requests for the same sentence made at once", async () => {
    const fetchAudio = vi.fn(async () => blob());
    const v = make(fetchAudio);
    await Promise.all([v.url("Hello there.", "en"), v.url("Hello there.", "en")]);
    expect(fetchAudio).toHaveBeenCalledTimes(1);
  });
  it("stops at the monthly budget and says nothing more", async () => {
    const fetchAudio = vi.fn(async () => blob());
    const v = make(fetchAudio, 12);
    expect(await v.url("Good try.", "en")).not.toBeNull(); // 9 characters
    expect(await v.url("Another sentence here.", "en")).toBeNull();
    expect(fetchAudio).toHaveBeenCalledTimes(1);
  });
  it("counts a new month from zero", async () => {
    const store = memory();
    const v = make(async () => blob(), 1000, store);
    await v.url("Good try.", "en");
    const later = new LiveVoice(async () => blob(), { monthlyChars: 1000, store, now: () => new Date("2027-01-02T10:00:00Z") });
    expect(later.used()).toBe(0);
  });
  it("returns null, not an error, when the service fails", async () => {
    const v = make(async () => {
      throw new Error("down");
    });
    expect(await v.url("Good try.", "en")).toBeNull();
  });
  it("never sends personal details", async () => {
    const fetchAudio = vi.fn(async () => blob());
    const v = make(fetchAudio);
    await v.url("Mail a@b.com now.", "en");
    expect(fetchAudio).toHaveBeenCalledWith("Mail now.", "en", "male");
  });
  it("keys a sentence by language and text", () => {
    expect(sentenceKey("en", "a")).not.toBe(sentenceKey("hi", "a"));
    expect(sentenceKey("en", "a")).toBe(sentenceKey("en", "a"));
  });
});

describe("the learner's choice of voice", () => {
  it("asks the service for the chosen voice and keeps each voice's sentences apart", async () => {
    const fetchAudio = vi.fn(async () => blob());
    const v = make(fetchAudio);
    await v.url("Hello there.", "en");
    v.setVoice("female");
    await v.url("Hello there.", "en");
    await v.url("Hello there.", "en"); // already made in this voice
    expect(fetchAudio.mock.calls.map((c) => (c as unknown[])[2])).toEqual(["male", "female"]);
  });
});

describe("httpFetchAudio", () => {
  it("posts the sentence as JSON with a JSON content type to /voice/speak", async () => {
    // A string body, not a jsdom Blob: jsdom's Blob has no stream(), which Node 22's Response calls ("object.stream is not a function")
    const send = vi.fn(async () => new Response("x", { status: 200 }));
    await httpFetchAudio(send)("Good try.", "en", "female");
    const [path, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe("/voice/speak");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["content-type"]).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({ text: "Good try.", lang: "en", voice: "female" });
  });
  it("treats a 204 (the server chose silence) as a failure, so nothing plays", async () => {
    await expect(httpFetchAudio(async () => new Response(null, { status: 204 }))("Hi.", "ne", "male")).rejects.toThrow();
  });
});

describe("one voice", () => {
  const rig = () => {
    const played: string[] = [];
    const p: ClipPlayer = { play: async (u) => (played.push(u), "ended"), stop: () => undefined };
    const speak = vi.fn();
    const sp = new Speaker({ speak, cancel: () => undefined, getVoices: () => [] } as unknown as SpeechSynthesis, "en");
    return { sp, played, p, speak };
  };
  const recorded = { lookup: (t: string) => ({ url: `clip:${t}` }), load: async () => undefined } as unknown as import("@/lib/jarvis/ui/narration").NarrationClips;

  it("says a recorded line with the live voice when it is on, not the recording", async () => {
    const { sp, played, p } = rig();
    sp.useClips(recorded, () => p);
    sp.useLive(make(async () => blob()));
    sp.set(true);
    sp.say("Hi, I am Brownie and welcome.");
    await vi.waitFor(() => expect(played).toHaveLength(1));
    expect(played[0].startsWith("clip:")).toBe(false);
  });
  it("uses the recording when the live voice is not on", async () => {
    const { sp, played, p } = rig();
    sp.useClips(recorded, () => p);
    sp.set(true);
    sp.say("Hi, I am Brownie and welcome.");
    await vi.waitFor(() => expect(played).toEqual(["clip:Hi, I am Brownie and welcome."]));
  });
  it("holds a line while a question is open and says it in the chosen voice afterwards", async () => {
    const { sp, played, p } = rig();
    sp.useClips(recorded, () => p);
    sp.set(true);
    sp.holdSpeech(true);
    sp.say("Hi, I am Brownie and welcome.");
    await new Promise((r) => setTimeout(r, 20));
    expect(played).toEqual([]);
    sp.useLive(make(async () => blob()));
    sp.holdSpeech(false);
    await vi.waitFor(() => expect(played).toHaveLength(1));
    expect(played[0].startsWith("clip:")).toBe(false);
  });
});

describe("sayLines: telling the page which line is being said", () => {
  const rig = () => {
    const played: string[] = [];
    const p: ClipPlayer = { play: async (u) => (played.push(u), "ended"), stop: () => undefined };
    const speak = vi.fn();
    const sp = new Speaker({ speak, cancel: () => undefined, getVoices: () => [] } as unknown as SpeechSynthesis, "en");
    sp.useClips(null, () => p);
    return { sp, played, speak };
  };

  it("with the made-to-order voice, each line is reported as it starts playing, in order", async () => {
    const { sp, played } = rig();
    sp.useLive(make(async () => blob()));
    sp.set(true);
    const started: Array<{ i: number; playedSoFar: number }> = [];
    sp.sayLines(["The aorta carries blood out.", "The valve keeps it moving one way.", "Now look at the left side."], (i) => started.push({ i, playedSoFar: played.length }));
    await vi.waitFor(() => expect(played).toHaveLength(3));
    expect(started.map((s) => s.i)).toEqual([0, 1, 2]);
    expect(started.map((s) => s.playedSoFar)).toEqual([0, 1, 2]); // each is reported just before its own audio plays
  });

  it("a line that cannot be made (over budget) is still reported, so the pointer moves even in silence", async () => {
    const { sp, played } = rig();
    sp.useLive(make(async () => blob(), 5)); // a budget too small for these lines: nothing can be made
    sp.set(true);
    const started: number[] = [];
    sp.sayLines(["One two three four five.", "Six seven eight."], (i) => started.push(i));
    await vi.waitFor(() => expect(started).toEqual([0, 1]));
    expect(played).toHaveLength(0);
  });

  it("with no live voice the lines are reported on an estimate from their length, and a new line cancels the old schedule", () => {
    vi.useFakeTimers();
    const { sp } = rig();
    sp.set(true);
    const started: number[] = [];
    sp.sayLines(["one two three four five six seven eight", "nine ten"], (i) => started.push(i));
    vi.advanceTimersByTime(100);
    expect(started).toEqual([0]);
    sp.stop(); // a newer line or Stop: the later report must not fire
    vi.advanceTimersByTime(60000);
    vi.useRealTimers();
    expect(started).toEqual([0]);
  });
});

describe("Speaker with the made-to-order voice", () => {
  const player = () => {
    const played: string[] = [];
    const p: ClipPlayer = { play: async (u) => (played.push(u), "ended"), stop: () => undefined };
    return { p, played };
  };
  it("speaks a line with no recording through it, sentence by sentence, with no browser voice", async () => {
    const { p, played } = player();
    const speak = vi.fn();
    const sp = new Speaker({ speak, cancel: () => undefined, getVoices: () => [] } as unknown as SpeechSynthesis, "en");
    sp.useClips(null, () => p);
    sp.useLive(make(async () => blob()));
    sp.set(true);
    sp.say("The current is the same everywhere in a series loop. The voltage splits across the bulbs instead.");
    await vi.waitFor(() => expect(played).toHaveLength(2));
    expect(speak).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(sp.speaking).toBe(false));
  });
  it("stays silent, not robotic, when the budget is used up", async () => {
    const { p, played } = player();
    const speak = vi.fn();
    const sp = new Speaker({ speak, cancel: () => undefined, getVoices: () => [] } as unknown as SpeechSynthesis, "en");
    sp.useClips(null, () => p);
    sp.useLive(make(async () => blob(), 0));
    sp.set(true);
    sp.say("Anything at all.");
    expect(played).toHaveLength(0);
    expect(speak).not.toHaveBeenCalled();
  });
});

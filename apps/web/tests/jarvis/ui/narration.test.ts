import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { authoredLines } from "@/lib/jarvis/scene/lines";
import { lineKey, NarrationClips, type ClipPlayer, type ClipResult, type Manifest } from "@/lib/jarvis/ui/narration";
import { Speaker } from "@/lib/jarvis/ui/speech";

const MANIFEST: Manifest = { version: 1, voice: "af_heart", model: "test", lines: { [lineKey("Hello there.")]: { f: "a.mp3", s: 1.2 } } };
const okFetch = (body: unknown, ok = true) => (async () => ({ ok, json: async () => body })) as unknown as typeof fetch;

describe("lineKey", () => {
  it("is stable, ignores spacing, and tells different sentences apart", () => {
    expect(lineKey("Hello there.")).toBe(lineKey("  Hello   there. "));
    expect(lineKey("Hello there.")).not.toBe(lineKey("Hello there!"));
    expect(lineKey("Hello there.")).toMatch(/^[0-9a-f]{14}$/);
    const keys = new Set(authoredLines().map(lineKey));
    expect(keys.size).toBe(authoredLines().length); // no two authored lines share a key
  });
});

describe("NarrationClips", () => {
  it("finds a recorded line once the manifest has loaded, and nothing before", async () => {
    const clips = new NarrationClips("/narration/en", okFetch(MANIFEST));
    expect(clips.lookup("Hello there.")).toBeNull();
    await clips.load();
    expect(clips.lookup("Hello there.")).toEqual({ url: "/narration/en/a.mp3", seconds: 1.2 });
    expect(clips.lookup("Something else.")).toBeNull();
    expect(clips.size).toBe(1);
  });

  it("finds nothing, and does not throw, when there is no manifest", async () => {
    for (const f of [okFetch(null, false), (async () => { throw new Error("offline"); }) as unknown as typeof fetch, okFetch({ version: 2 })]) {
      const clips = new NarrationClips("/x", f);
      await clips.load();
      expect(clips.lookup("Hello there.")).toBeNull();
    }
  });

  it("fetches the manifest once", async () => {
    const f = vi.fn(okFetch(MANIFEST));
    const clips = new NarrationClips("/x", f as unknown as typeof fetch);
    await Promise.all([clips.load(), clips.load()]);
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe("Speaker with recorded lines", () => {
  function fakeClipPlayer() {
    const played: string[] = [];
    let finish: ((r: ClipResult) => void) | null = null;
    let next: ClipResult = "ended";
    const player: ClipPlayer = {
      play: (url) => {
        played.push(url);
        return new Promise<ClipResult>((res) => {
          finish = res;
        });
      },
      stop: () => {
        const f = finish;
        finish = null;
        f?.("stopped");
      },
    };
    return { player, played, end: (r: ClipResult = next) => finish?.(r), setNext: (r: ClipResult) => (next = r) };
  }
  const flush = () => new Promise((r) => setTimeout(r, 0));
  const browser = () => {
    const spoken: string[] = [];
    vi.stubGlobal("SpeechSynthesisUtterance", class { onend?: () => void; onerror?: () => void; lang = ""; rate = 1; pitch = 1; voice: unknown; constructor(public text: string) {} });
    const synth = { speak: (u: { text: string }) => spoken.push(u.text), cancel: vi.fn(), getVoices: () => [] } as unknown as SpeechSynthesis;
    return { synth, spoken };
  };
  const loaded = async () => {
    const c = new NarrationClips("/n", okFetch(MANIFEST));
    await c.load();
    return c;
  };

  it("plays the recording, not the browser voice, and reports idle when it ends", async () => {
    vi.unstubAllGlobals();
    const { synth, spoken } = browser();
    const f = fakeClipPlayer();
    const sp = new Speaker(synth, "en");
    sp.allowBrowserVoice(true);
    sp.set(true);
    sp.useClips(await loaded(), () => f.player);
    const idle = vi.fn();
    sp.subscribe({ onIdle: idle });
    sp.say("Hello there.");
    await flush();
    expect(f.played).toEqual(["/n/a.mp3"]);
    expect(spoken).toEqual([]);
    expect(sp.speaking).toBe(true);
    f.end("ended");
    await flush();
    expect(idle).toHaveBeenCalledTimes(1);
    expect(sp.speaking).toBe(false);
    vi.unstubAllGlobals();
  });

  it("speaks more slowly when asked, for a live line and for a recording", async () => {
    vi.unstubAllGlobals();
    const utterances: Array<{ text: string; rate: number }> = [];
    vi.stubGlobal("SpeechSynthesisUtterance", class { onend?: () => void; onerror?: () => void; lang = ""; rate = 1; pitch = 1; voice: unknown; constructor(public text: string) { utterances.push(this as unknown as { text: string; rate: number }); } });
    const synth = { speak: vi.fn(), cancel: vi.fn(), getVoices: () => [] } as unknown as SpeechSynthesis;
    const setRate = vi.fn();
    const player: ClipPlayer = { play: () => new Promise<ClipResult>(() => undefined), stop: () => undefined, setRate };
    const sp = new Speaker(synth, "en");
    sp.allowBrowserVoice(true);
    sp.set(true);
    sp.useClips(await loaded(), () => player);
    sp.say("A sentence nobody recorded.");
    await flush();
    expect(utterances[0]!.rate).toBeCloseTo(0.97, 5);
    sp.setRate(0.8);
    sp.stop(); // the first line ends, so the next one starts at once
    sp.say("Another sentence nobody recorded.");
    await flush();
    expect(utterances[1]!.rate).toBeCloseTo(0.97 * 0.8, 5);
    sp.stop();
    sp.say("Hello there."); // a recorded line: the player is made, told the rate, and plays it
    await flush();
    expect(setRate).toHaveBeenCalledWith(0.8);
    vi.unstubAllGlobals();
  });

  it("speaks a line with no recording the usual way", async () => {
    vi.unstubAllGlobals();
    const { synth, spoken } = browser();
    const f = fakeClipPlayer();
    const sp = new Speaker(synth, "en");
    sp.allowBrowserVoice(true);
    sp.set(true);
    sp.useClips(await loaded(), () => f.player);
    sp.say("A sentence nobody recorded.");
    await flush();
    expect(f.played).toEqual([]);
    expect(spoken).toEqual(["A sentence nobody recorded."]);
    vi.unstubAllGlobals();
  });

  it("speaks the line itself if the recording cannot be played", async () => {
    vi.unstubAllGlobals();
    const { synth, spoken } = browser();
    const f = fakeClipPlayer();
    const sp = new Speaker(synth, "en");
    sp.allowBrowserVoice(true);
    sp.set(true);
    sp.useClips(await loaded(), () => f.player);
    sp.say("Hello there.");
    await flush();
    f.end("failed");
    await flush();
    expect(spoken).toEqual(["Hello there."]);
    vi.unstubAllGlobals();
  });

  it("Stop and a newer line cut a recording at once, with no idle report", async () => {
    vi.unstubAllGlobals();
    const { synth } = browser();
    const f = fakeClipPlayer();
    const sp = new Speaker(synth, "en");
    sp.allowBrowserVoice(true);
    sp.set(true);
    sp.useClips(await loaded(), () => f.player);
    const idle = vi.fn();
    sp.subscribe({ onIdle: idle });
    sp.say("Hello there.");
    await flush();
    sp.stop();
    await flush();
    expect(idle).not.toHaveBeenCalled();
    expect(sp.speaking).toBe(false);
    vi.unstubAllGlobals();
  });

  it("is used for English only", async () => {
    vi.unstubAllGlobals();
    const { synth, spoken } = browser();
    const f = fakeClipPlayer();
    const sp = new Speaker(synth, "hi");
    sp.allowBrowserVoice(true);
    sp.set(true);
    sp.useClips(await loaded(), () => f.player);
    sp.say("Hello there.");
    await flush();
    expect(f.played).toEqual([]);
    expect(spoken).toEqual(["Hello there."]);
    vi.unstubAllGlobals();
  });
});

describe("the recordings match the words", () => {
  const dir = join(process.cwd(), "public", "narration", "en");
  const manifestPath = join(dir, "manifest.json");

  it("has a recording for every authored line, a file for each, and no recording for words that no longer exist", () => {
    expect(existsSync(manifestPath), "run `npm run narration` to record the lines").toBe(true);
    const m = JSON.parse(readFileSync(manifestPath, "utf8")) as Manifest;
    const lines = authoredLines();
    const missing = lines.filter((l) => !m.lines[lineKey(l)]);
    expect(missing, `these lines have no recording (run \`npm run narration\`):\n${missing.join("\n")}`).toEqual([]);
    const live = new Set(lines.map(lineKey));
    const stale = Object.keys(m.lines).filter((k) => !live.has(k));
    expect(stale, "recordings of words that were changed or removed: run `npm run narration`").toEqual([]);
    for (const k of live) {
      const f = join(dir, m.lines[k].f);
      expect(existsSync(f), m.lines[k].f).toBe(true);
      expect(statSync(f).size, m.lines[k].f).toBeGreaterThan(2000); // a real recording, not an empty file
      expect(m.lines[k].s).toBeGreaterThan(0.5);
      expect(m.lines[k].s).toBeLessThan(30);
    }
  });
});

describe("the browser voice is off by default", () => {
  it("stays silent for a line with no recording and no natural voice", () => {
    const spoken: string[] = [];
    const synth = { speak: (u: { text: string }) => spoken.push(u.text), cancel: () => undefined, getVoices: () => [] } as unknown as SpeechSynthesis;
    (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = class {
      constructor(public text: string) {}
    };
    const sp = new Speaker(synth, "en");
    sp.set(true);
    sp.say("Hello there.");
    expect(spoken).toEqual([]);
    expect(sp.speaking).toBe(false);
  });
});

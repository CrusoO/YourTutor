import { describe, expect, it, vi } from "vitest";
import { NeuralVoice, type Clip, type NeuralEngine, type Player } from "@/lib/jarvis/ui/neural";
import { Speaker } from "@/lib/jarvis/ui/speech";

const clip = (n = 4): Clip => ({ samples: new Float32Array(n).fill(0.1), rate: 24000 });

function engine(over: Partial<NeuralEngine> = {}): NeuralEngine & { texts: string[] } {
  const texts: string[] = [];
  return { texts, generate: async (t: string) => (texts.push(t), clip()), ...over };
}

/** A player that finishes a clip only when the test says so. */
function fakePlayer() {
  const played: Clip[] = [];
  let finish: (() => void) | null = null;
  const player: Player = {
    play: (c) => {
      played.push(c);
      return new Promise<void>((res) => {
        finish = res;
      });
    },
    stop: () => {
      const f = finish;
      finish = null;
      f?.();
    },
  };
  return { player, played, end: () => finish?.() };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("NeuralVoice", () => {
  it("loads once, reports progress and becomes ready", async () => {
    const seen: Array<[string, number]> = [];
    const voice = new NeuralVoice(async (onProgress) => {
      onProgress(40);
      return engine();
    });
    voice.subscribe((s, p) => seen.push([s, p]));
    expect(voice.ready).toBe(false);
    const [a, b] = await Promise.all([voice.start(), voice.start()]);
    expect(a && b).toBe(true);
    expect(voice.ready).toBe(true);
    expect(seen).toEqual([["loading", 0], ["loading", 40], ["ready", 100]]);
    expect(await voice.start()).toBe(true);
  });

  it("is not used when the device is too slow for live speech", async () => {
    const slow = new NeuralVoice(async () => ({
      generate: async () => {
        await new Promise((r) => setTimeout(r, 60));
        return { samples: new Float32Array(24000).fill(0.1), rate: 24000 }; // one second of speech took 60 ms: fast
      },
    }));
    expect(await slow.start()).toBe(true);
    const crawl = new NeuralVoice(async () => ({
      generate: async () => {
        await new Promise((r) => setTimeout(r, 1500));
        return { samples: new Float32Array(24000).fill(0.1), rate: 24000 }; // one second of speech took 1.5 s: too slow
      },
    }));
    expect(await crawl.start()).toBe(false);
    expect(crawl.state).toBe("slow");
    expect(crawl.ready).toBe(false);
    expect(crawl.factor).toBeGreaterThan(0.9);
  }, 20000);

  it("fails quietly, and a later start can try again", async () => {
    let tries = 0;
    const voice = new NeuralVoice(async () => {
      if (++tries === 1) throw new Error("offline");
      return engine();
    });
    expect(await voice.start()).toBe(false);
    expect(voice.state).toBe("failed");
    expect(voice.ready).toBe(false);
    await expect(voice.generate("hi")).rejects.toThrow();
    expect(await voice.start()).toBe(true);
  });
});

describe("Speaker with the natural voice", () => {
  /** A ready voice. Loading runs two speed-check sentences, so what the engine heard is cleared afterwards. */
  const readyVoice = async (e: NeuralEngine & { texts?: string[] } = engine()) => {
    const v = new NeuralVoice(async () => e);
    await v.start();
    e.texts?.splice(0);
    return v;
  };
  const browser = () => {
    const spoken: string[] = [];
    vi.stubGlobal("SpeechSynthesisUtterance", class { text: string; onend?: () => void; onerror?: () => void; lang = ""; rate = 1; pitch = 1; voice: unknown; constructor(t: string) { this.text = t; } });
    const synth = { speak: (u: { text: string }) => spoken.push(u.text), cancel: vi.fn(), getVoices: () => [] } as unknown as SpeechSynthesis;
    return { synth, spoken };
  };

  it("speaks with the browser voice until the natural voice is ready, then switches", async () => {
    vi.unstubAllGlobals();
    const { synth, spoken } = browser();
    const { player, played, end } = fakePlayer();
    const sp = new Speaker(synth, "en", () => player);
    sp.allowBrowserVoice(true);
    sp.set(true);
    const nv = new NeuralVoice(async () => engine());
    sp.useNeural(nv);
    sp.say("First line.");
    expect(spoken).toEqual(["First line."]);
    expect(sp.natural).toBe(false);
    await nv.start();
    expect(sp.natural).toBe(true);
    sp.stop(); // the first line is interrupted, so the next one is said by the natural voice at once
    sp.say("Second line.");
    await flush();
    expect(played).toHaveLength(1);
    expect(spoken).toEqual(["First line."]); // the browser was not used again
    end();
    vi.unstubAllGlobals();
  });

  it("makes the next sentence while the current one plays, says each in turn, and reports idle only after the last", async () => {
    const e = engine();
    const { player, played, end } = fakePlayer();
    const sp = new Speaker(undefined, "en", () => player);
    sp.allowBrowserVoice(true);
    sp.set(true);
    sp.useNeural(await readyVoice(e));
    const idle = vi.fn();
    sp.subscribe({ onIdle: idle });
    sp.say("The image is 30 cm away. Where will it form?");
    await flush();
    expect(e.texts).toEqual(["The image is 30 centimetres away.", "Where will it form?"]); // both made, the second while the first plays
    expect(played).toHaveLength(1);
    end();
    await flush();
    expect(played).toHaveLength(2);
    expect(idle).not.toHaveBeenCalled();
    end();
    await flush();
    expect(idle).toHaveBeenCalledTimes(1);
    expect(sp.speaking).toBe(false);
  });

  it("Stop and a newer line cut the old one at once", async () => {
    const { player, played } = fakePlayer();
    const sp = new Speaker(undefined, "en", () => player);
    sp.allowBrowserVoice(true);
    sp.set(true);
    sp.useNeural(await readyVoice());
    const idle = vi.fn();
    sp.subscribe({ onIdle: idle });
    sp.say("One sentence is here. Another follows.");
    await flush();
    sp.stop();
    await flush();
    expect(played).toHaveLength(1);
    expect(idle).not.toHaveBeenCalled();
    expect(sp.speaking).toBe(false);
  });

  it("falls back to the browser voice for the rest of a line if the natural voice fails", async () => {
    vi.unstubAllGlobals();
    const { synth, spoken } = browser();
    let n = 0;
    const flaky = engine({ generate: async () => { if (++n === 4) throw new Error("oops"); return clip(); } }); // calls 1 and 2 are the speed check
    const { player, end } = fakePlayer();
    const sp = new Speaker(synth, "en", () => player);
    sp.allowBrowserVoice(true);
    sp.set(true);
    sp.useNeural(await readyVoice(flaky));
    sp.say("First sentence is long enough. Second sentence follows it.");
    await flush();
    end();
    await flush();
    expect(spoken).toEqual(["Second sentence follows it."]);
    vi.unstubAllGlobals();
  });

  it("is used for English only", async () => {
    const e = engine();
    const sp = new Speaker(undefined, "hi", () => fakePlayer().player);
    sp.allowBrowserVoice(true);
    sp.set(true);
    sp.useNeural(await readyVoice(e));
    expect(sp.natural).toBe(false);
    sp.say("नमस्ते");
    await flush();
    expect(e.texts).toEqual([]);
  });

  it("stays silent when switched off", async () => {
    const e = engine();
    const sp = new Speaker(undefined, "en", () => fakePlayer().player);
    sp.allowBrowserVoice(true);
    sp.useNeural(await readyVoice(e));
    sp.say("Nobody is listening.");
    await flush();
    expect(e.texts).toEqual([]);
  });
});

import { describe, expect, it, vi } from "vitest";
import { Endpointer, rms } from "@/lib/jarvis/ui/vad";
import { asrModelFor, LocalAsr, LocalListener, to16k, type AsrEngine, type Capture } from "@/lib/jarvis/ui/local-listen";

const SLICE_MS = 128;
const quiet = () => 0.002;
const loud = () => 0.08;

describe("Endpointer", () => {
  function run(levels: number[], ms = SLICE_MS) {
    const e = new Endpointer();
    return levels.map((l) => e.push(l, ms));
  }

  it("learns the room first, starts speech after two loud slices in a row, and ends it after a pause", () => {
    const levels = [...Array(3).fill(quiet()), loud(), loud(), loud(), loud(), ...Array(10).fill(quiet())];
    const events = run(levels);
    expect(events.indexOf("start")).toBe(4); // the second loud slice
    expect(events.filter((x) => x === "start")).toHaveLength(1);
    expect(events.indexOf("end")).toBeGreaterThan(events.indexOf("start"));
    expect(events.filter((x) => x === "end")).toHaveLength(1);
  });

  it("ignores a single click and anything in the first moments", () => {
    expect(run([loud(), loud(), ...Array(3).fill(quiet()), loud(), ...Array(6).fill(quiet())]).includes("start")).toBe(false);
  });

  it("copes with a noisy room: the background level raises the bar", () => {
    const noise = 0.03;
    const events = run([...Array(4).fill(noise), noise * 1.5, noise * 1.5, noise * 1.5, ...Array(4).fill(noise)]);
    expect(events).not.toContain("start"); // slightly louder than the room is not speech
    expect(run([...Array(4).fill(noise), noise * 5, noise * 5, noise * 5]).includes("start")).toBe(true);
  });

  it("gives up when nobody speaks, and cuts a very long sentence off", () => {
    expect(run(Array(70).fill(quiet())).includes("timeout")).toBe(true);
    const long = run([...Array(3).fill(quiet()), ...Array(200).fill(loud())]);
    expect(long.includes("end")).toBe(true);
  });

  it("rms is the loudness of a slice", () => {
    expect(rms(new Float32Array(100).fill(0.5))).toBeCloseTo(0.5);
    expect(rms(new Float32Array(0))).toBe(0);
  });
});

describe("to16k", () => {
  it("leaves 16 kHz alone and resamples other rates to about the right length", () => {
    const a = new Float32Array(1600);
    expect(to16k(a, 16000)).toBe(a);
    expect(to16k(new Float32Array(4800), 48000).length).toBe(1600);
    expect(to16k(new Float32Array(4410), 44100).length).toBe(1600);
  });
});

describe("LocalAsr", () => {
  it("loads once, reports progress, and can try again after a failure", async () => {
    const seen: Array<[string, number]> = [];
    let tries = 0;
    const asr = new LocalAsr("m", async (_m, progress) => {
      if (++tries === 1) throw new Error("offline");
      progress(50);
      return { transcribe: async () => "hello" };
    });
    asr.subscribe((s, p) => seen.push([s, p]));
    expect(await asr.start()).toBe(false);
    expect(asr.state).toBe("failed");
    expect(await asr.start()).toBe(true);
    expect(asr.ready).toBe(true);
    expect(seen.map((s) => s[0])).toEqual(["loading", "failed", "loading", "loading", "ready"]);
    expect(await asr.transcribe(new Float32Array(1), "en")).toBe("hello");
  });

  it("chooses the English model for English and the multilingual one for other languages", () => {
    expect(asrModelFor("en")).toMatch(/\.en$/);
    expect(asrModelFor("en-IN")).toMatch(/\.en$/);
    expect(asrModelFor("hi")).not.toMatch(/\.en$/);
  });
});

/** A microphone that plays a script of loudness levels, one slice each, then stays silent. */
function fakeCapture(script: number[], rate = 16000) {
  let closed = false;
  const capture: Capture = {
    open: async (onFrame) => {
      const timer = setInterval(() => {
        const next = script.length ? script.shift()! : 0.001;
        onFrame(new Float32Array(2048).fill(next), rate);
      }, 1);
      return () => {
        closed = true;
        clearInterval(timer);
      };
    },
  };
  return { capture, wasClosed: () => closed };
}

async function readyAsr(text: string | (() => Promise<string>) = "hello there") {
  const engine: AsrEngine = { transcribe: async () => (typeof text === "function" ? text() : text) };
  const asr = new LocalAsr("m", async () => engine);
  await asr.start();
  return asr;
}

function handlers() {
  const events: string[] = [];
  return {
    events,
    h: {
      onInterim: (t: string) => events.push(`interim:${t}`),
      onFinal: (t: string) => events.push(`final:${t}`),
      onError: (k: string) => events.push(`error:${k}`),
      onEnd: () => events.push("end"),
    },
  };
}

const waitFor = async (fn: () => boolean, ms = 3000) => {
  const t0 = Date.now();
  while (!fn() && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 5));
};

const SENTENCE = [...Array(3).fill(0.002), ...Array(6).fill(0.08), ...Array(10).fill(0.002)];

describe("LocalListener", () => {
  it("listens, finds the end of the sentence, turns it into text, and closes the microphone", async () => {
    const { capture, wasClosed } = fakeCapture([...SENTENCE]);
    const l = new LocalListener(await readyAsr("A candle is thirty centimetres away."), "en", capture);
    const { events, h } = handlers();
    expect(l.active).toBe(false);
    l.start(h);
    expect(l.active).toBe(true);
    await waitFor(() => events.includes("end"));
    expect(events).toEqual(["final:A candle is thirty centimetres away.", "end"]);
    expect(wasClosed()).toBe(true);
    expect(l.active).toBe(false);
  });

  it("drops sound notes like [BLANK_AUDIO] and says nothing was heard", async () => {
    const { capture } = fakeCapture([...SENTENCE]);
    const l = new LocalListener(await readyAsr("[BLANK_AUDIO]"), "en", capture);
    const { events, h } = handlers();
    l.start(h);
    await waitFor(() => events.includes("end"));
    expect(events).toEqual(["error:silent", "end"]);
  });

  it("says nothing was heard when nobody speaks", async () => {
    const { capture } = fakeCapture(Array(120).fill(0.002));
    const l = new LocalListener(await readyAsr(), "en", capture);
    const { events, h } = handlers();
    l.start(h);
    await waitFor(() => events.includes("end"), 5000);
    expect(events).toEqual(["error:silent", "end"]);
  }, 10000);

  it("reports a refused microphone as denied", async () => {
    const refuse: Capture = { open: async () => { throw new Error("NotAllowedError"); } };
    const l = new LocalListener(await readyAsr(), "en", refuse);
    const { events, h } = handlers();
    l.start(h);
    await waitFor(() => events.includes("end"));
    expect(events).toEqual(["error:denied", "end"]);
  });

  it("a tap on stop sends what was heard so far", async () => {
    const { capture } = fakeCapture([...Array(3).fill(0.002), ...Array(200).fill(0.08)]);
    const l = new LocalListener(await readyAsr("stop now"), "en", capture);
    const { events, h } = handlers();
    l.start(h);
    await new Promise((r) => setTimeout(r, 120));
    l.stop();
    await waitFor(() => events.includes("end"));
    expect(events).toEqual(["final:stop now", "end"]);
  });

  it("abort closes the microphone and says nothing", async () => {
    // The slices are pushed by hand, so the sentence cannot finish before abort() runs (a timed pump raced with the abort on a slow machine).
    const mic: { push?: (samples: Float32Array, rate: number) => void } = {};
    let closed = false;
    const capture: Capture = {
      open: async (onFrame) => {
        mic.push = onFrame;
        return () => {
          closed = true;
        };
      },
    };
    const l = new LocalListener(await readyAsr(), "en", capture);
    const { events, h } = handlers();
    l.start(h);
    await new Promise((r) => setTimeout(r, 0)); // the microphone has opened
    for (const level of SENTENCE.slice(0, 9)) mic.push?.(new Float32Array(2048).fill(level), 16000); // the learner is mid-sentence
    l.abort();
    await new Promise((r) => setTimeout(r, 30));
    expect(events).toEqual([]);
    expect(closed).toBe(true);
    expect(l.active).toBe(false);
  });

  it("a failing model ends with a plain error, not a hang", async () => {
    const { capture } = fakeCapture([...SENTENCE]);
    const l = new LocalListener(await readyAsr(async () => { throw new Error("boom"); }), "en", capture);
    const { events, h } = handlers();
    l.start(h);
    await waitFor(() => events.includes("end"));
    expect(events).toEqual(["error:other", "end"]);
  });
});

vi.setConfig({ testTimeout: 15000 });

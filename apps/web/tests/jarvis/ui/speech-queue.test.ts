import { afterEach, describe, expect, it, vi } from "vitest";
import { LiveVoice, type BudgetStore } from "@/lib/jarvis/ui/live-voice";
import type { ClipPlayer } from "@/lib/jarvis/ui/narration";
import { Speaker } from "@/lib/jarvis/ui/speech";

/** Brownie with the made-to-order voice, where each sentence is a "sound" that finishes only when the test says so. */
function rig() {
  const asked: string[] = []; // the sentences, in the order they were made
  const heard: string[] = []; // the sentences, in the order they were played
  const ends: Array<() => void> = [];
  const memory = new Map<string, string>();
  const store: BudgetStore = { get: (k) => memory.get(k) ?? null, set: (k, v) => void memory.set(k, v) };
  let n = 0;
  const texts: string[] = [];
  const live = new LiveVoice(
    async (text) => {
      asked.push(text);
      texts.push(text);
      return new Blob([text]);
    },
    { monthlyChars: 100000, store, makeUrl: () => `blob:${n++}` },
  );
  const player: ClipPlayer = {
    play: (url) =>
      new Promise((resolve) => {
        heard.push(texts[Number(url.split(":")[1])]);
        ends.push(() => resolve("ended"));
      }),
    stop: () => {},
  };
  const speaker = new Speaker({ speak: vi.fn(), cancel: () => {}, getVoices: () => [] } as unknown as SpeechSynthesis, "en");
  speaker.useClips(null, () => player);
  speaker.useLive(live);
  speaker.set(true);
  const finishCurrent = async () => {
    await vi.waitFor(() => expect(ends.length).toBeGreaterThan(0));
    ends.shift()!();
  };
  return { speaker, heard, finishCurrent };
}

afterEach(() => vi.useRealTimers());

describe("Brownie's own lines never cut each other off", () => {
  it("three lines said in the same instant are all heard, in order (the bug: only the last was heard)", async () => {
    const { speaker, heard, finishCurrent } = rig();
    speaker.say("The answer to your question is a long explanation.");
    speaker.say("Let me show you.");
    speaker.say("Watch the picture build as I explain.");
    await vi.waitFor(() => expect(heard).toEqual(["The answer to your question is a long explanation."]));
    await finishCurrent();
    await vi.waitFor(() => expect(heard).toHaveLength(2));
    await finishCurrent();
    await vi.waitFor(() => expect(heard).toHaveLength(3));
    expect(heard).toEqual(["The answer to your question is a long explanation.", "Let me show you.", "Watch the picture build as I explain."]);
  });

  it("the waiting lines start with no gap and with no 'stopped speaking' flicker between them", async () => {
    const { speaker, finishCurrent } = rig();
    const changes: boolean[] = [];
    speaker.subscribe({ onSpeaking: (s) => changes.push(s) });
    speaker.say("First line here.");
    speaker.say("Second line here.");
    await vi.waitFor(() => expect(changes).toEqual([true]));
    await finishCurrent();
    await vi.waitFor(() => expect(speaker.speaking).toBe(true));
    await finishCurrent();
    await vi.waitFor(() => expect(speaker.speaking).toBe(false));
    expect(changes).toEqual([true, false]); // one run of speech, not two
  });

  it("onIdle fires once, when everything waiting has been said", async () => {
    const { speaker, finishCurrent } = rig();
    const idle = vi.fn();
    speaker.subscribe({ onIdle: idle });
    speaker.say("First line here.");
    speaker.say("Second line here.");
    await finishCurrent();
    await vi.waitFor(() => expect(speaker.speaking).toBe(true));
    expect(idle).not.toHaveBeenCalled();
    await finishCurrent();
    await vi.waitFor(() => expect(idle).toHaveBeenCalledTimes(1));
  });

  it("a reply with lines (pointing) also waits its turn and reports its lines when it starts", async () => {
    const { speaker, heard, finishCurrent } = rig();
    const started: number[] = [];
    speaker.say("Something already being said.");
    speaker.sayLines(["The aorta carries blood out.", "The valve keeps it moving."], (i) => started.push(i));
    await new Promise((r) => setTimeout(r, 30));
    expect(started).toEqual([]); // not before the first line has finished
    await finishCurrent();
    await vi.waitFor(() => expect(heard).toContain("The aorta carries blood out."));
    expect(started).toEqual([0]);
    await finishCurrent();
    await vi.waitFor(() => expect(started).toEqual([0, 1]));
  });
});

describe("only the learner interrupts", () => {
  it("stop() ends the line being said and drops the ones waiting", async () => {
    const { speaker, heard } = rig();
    speaker.say("First line here.");
    speaker.say("Second line here.");
    speaker.say("Third line here.");
    await vi.waitFor(() => expect(heard).toHaveLength(1));
    speaker.stop();
    await new Promise((r) => setTimeout(r, 40));
    expect(heard).toEqual(["First line here."]); // the other two never start
    expect(speaker.speaking).toBe(false);
  });

  it("after a stop, the next line speaks at once", async () => {
    const { speaker, heard } = rig();
    speaker.say("First line here.");
    await vi.waitFor(() => expect(heard).toHaveLength(1));
    speaker.stop();
    speaker.say("A fresh start.");
    await vi.waitFor(() => expect(heard).toEqual(["First line here.", "A fresh start."]));
  });

  it("a line stuck for a minute and a half cannot block everything after it", async () => {
    vi.useFakeTimers();
    const { speaker, heard } = rig();
    speaker.say("This one never finishes.");
    await vi.advanceTimersByTimeAsync(10);
    expect(heard).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(95_000);
    speaker.say("But this one still starts.");
    await vi.advanceTimersByTimeAsync(10);
    expect(heard).toEqual(["This one never finishes.", "But this one still starts."]);
  });
});

import { describe, expect, it, vi } from "vitest";
import { pickVoice, sentences, speakable } from "@/lib/jarvis/ui/voice";
import { Speaker } from "@/lib/jarvis/ui/speech";

const v = (name: string, lang: string, localService = true, def = false) => ({ name, lang, localService, default: def });

describe("pickVoice", () => {
  it("prefers a natural or neural voice over the flat default", () => {
    const voices = [
      v("Microsoft David Desktop - English (United States)", "en-US", true, true),
      v("Microsoft Zira Desktop - English (United States)", "en-US"),
      v("Microsoft Aria Online (Natural) - English (United States)", "en-US", false),
      v("Google UK English Female", "en-GB", false),
    ];
    expect(pickVoice(voices, "en")?.name).toContain("Aria Online (Natural)");
  });

  it("takes an upgraded Apple voice, and a Chrome network voice when nothing better exists", () => {
    expect(pickVoice([v("Samantha", "en-US", true, true), v("Samantha (Enhanced)", "en-US")], "en")?.name).toBe("Samantha (Enhanced)");
    expect(pickVoice([v("Microsoft David Desktop", "en-US", true, true), v("Google US English", "en-US", false)], "en")?.name).toBe("Google US English");
  });

  it("prefers the exact region when the quality is the same", () => {
    expect(pickVoice([v("Voice One", "en-US"), v("Voice Two", "en-IN")], "en-IN")?.name).toBe("Voice Two");
  });

  it("never picks a voice for another language, and returns null when none fits", () => {
    expect(pickVoice([v("Google हिन्दी", "hi-IN", false)], "en")).toBeNull();
    expect(pickVoice([], "en")).toBeNull();
  });
});

describe("speakable", () => {
  it.each([
    ["The image is 30 cm from the mirror.", "The image is 30 centimetres from the mirror."],
    ["It travels at 12 m/s.", "It travels at 12 metres per second."],
    ["The acceleration is 5 m/s^2.", "The acceleration is 5 metres per second squared."],
    ["A force of 10 N acts.", "A force of 10 newtons acts."],
    ["A 12 V battery and a 4 ohm resistor.", "A 12 volts battery and a 4 ohms resistor."],
    ["Use 1/v = 1/f - 1/u.", "Use one over v equals one over f minus one over u."],
    ["It is 3 × 10^8 m/s.", "It is 3 times ten to the 8 metres per second."],
    ["Good job! **Nice** one.", "Good job! Nice one."],
  ])("says %s", (text, spoken) => expect(speakable(text)).toBe(spoken));

  it("leaves plain sentences alone", () => {
    expect(speakable("Hi, I am Brownie, your study buddy.")).toBe("Hi, I am Brownie, your study buddy.");
  });
});

describe("sentences", () => {
  it("splits into sentences and keeps tiny fragments with the next one", () => {
    expect(sentences("Good. Now look at the mirror. Where does the image form?")).toEqual(["Good. Now look at the mirror.", "Where does the image form?"]);
    expect(sentences("One sentence only")).toEqual(["One sentence only"]);
  });
});

describe("Speaker", () => {
  function fakeSynth() {
    const spoken: Array<{ text: string; voice: unknown; onend?: () => void }> = [];
    const synth = {
      speak: (u: { text: string; voice: unknown; onend?: () => void }) => spoken.push(u),
      cancel: vi.fn(),
      getVoices: () => [v("Microsoft David Desktop", "en-US", true, true), v("Microsoft Aria Online (Natural)", "en-US", false)],
    };
    return { synth: synth as unknown as SpeechSynthesis, spoken };
  }
  function stubUtterance() {
    vi.stubGlobal("SpeechSynthesisUtterance", class { text: string; voice: unknown; lang = ""; rate = 1; pitch = 1; onend?: () => void; onerror?: () => void; constructor(t: string) { this.text = t; } });
  }

  it("uses the best voice, says each sentence in turn, and reports idle only after the last", () => {
    stubUtterance();
    const { synth, spoken } = fakeSynth();
    const sp = new Speaker(synth, "en");
    sp.allowBrowserVoice(true);
    const idle = vi.fn();
    sp.subscribe({ onIdle: idle });
    sp.set(true);
    sp.say("The image is 30 cm away. Where will it form?");
    expect(spoken.map((u) => u.text)).toEqual(["The image is 30 centimetres away."]);
    expect((spoken[0].voice as { name: string }).name).toContain("Aria");
    spoken[0].onend?.();
    expect(spoken.map((u) => u.text)).toEqual(["The image is 30 centimetres away.", "Where will it form?"]);
    expect(idle).not.toHaveBeenCalled();
    spoken[1].onend?.();
    expect(idle).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("stops the rest of a line when a newer one starts or Stop is tapped", () => {
    stubUtterance();
    const { synth, spoken } = fakeSynth();
    const sp = new Speaker(synth, "en");
    sp.allowBrowserVoice(true);
    sp.set(true);
    sp.say("First sentence is here. Second sentence follows.");
    sp.stop();
    spoken[0].onend?.();
    expect(spoken).toHaveLength(1);
    expect(sp.speaking).toBe(false);
    vi.unstubAllGlobals();
  });
});

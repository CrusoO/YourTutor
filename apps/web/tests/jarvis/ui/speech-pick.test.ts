import { afterEach, describe, expect, it, vi } from "vitest";
import { Listener } from "@/lib/jarvis/ui/listen";
import { screenCommand } from "@/lib/jarvis/ui/commands";
import { hintWords, isEcho, isEchoLoose, isInterrupt, pickBestAlternative, speechLang } from "@/lib/jarvis/ui/speech-pick";

describe("choosing the right words from the engine's guesses", () => {
  const hints = hintWords("Zoom in", "Left ventricle", "Make it still", "Aorta");

  it("takes the most confident guess when nothing on the page helps", () => {
    expect(pickBestAlternative([{ text: "make it steel", confidence: 0.82 }, { text: "make it still", confidence: 0.6 }], new Set())).toBe("make it steel");
  });

  it("prefers the guess that matches the page when the engine is nearly as sure of it", () => {
    const alts = [
      { text: "make it steel", confidence: 0.82 },
      { text: "make it still", confidence: 0.79 },
    ];
    expect(pickBestAlternative(alts, hints)).toBe("make it still"); // "still" is a word Brownie understands
  });

  it("does not overrule an engine that is clearly sure of a different phrase", () => {
    const alts = [
      { text: "what is the weather today", confidence: 0.95 },
      { text: "what is the left ventricle", confidence: 0.4 },
    ];
    expect(pickBestAlternative(alts, hints)).toBe("what is the weather today");
  });

  it("counts at most three matching words, and each word once", () => {
    const many = hintWords("aorta aorta aorta valve atrium ventricle");
    const a = pickBestAlternative([{ text: "aorta aorta aorta aorta", confidence: 0.5 }, { text: "something else entirely", confidence: 0.7 }], many);
    expect(a).toBe("something else entirely"); // repeating one hint word is worth one match, not four
  });

  it("skips empty guesses and returns an empty string when there are none", () => {
    expect(pickBestAlternative([{ text: "  ", confidence: 0.99 }, { text: "hello there", confidence: 0.4 }], hints)).toBe("hello there");
    expect(pickBestAlternative([], hints)).toBe("");
  });

  it("builds the list of words from labels, ignoring short words and punctuation", () => {
    const w = hintWords("The aorta, (big) vein!", undefined, null, "to an of");
    expect([...w].sort()).toEqual(["aorta", "big", "the", "vein"]);
  });
});

describe("the language the recogniser is given", () => {
  it("gives English the Indian-English model, and keeps any region the browser already named", () => {
    expect(speechLang("en")).toBe("en-IN");
    expect(speechLang("hi")).toBe("hi-IN");
    expect(speechLang("ne")).toBe("ne-NP");
    expect(speechLang("en-GB")).toBe("en-GB");
    expect(speechLang("")).toBe("en-IN");
    expect(speechLang("fr")).toBe("fr"); // an unknown language is passed through
  });
});

class Rec {
  static last: Rec | null = null;
  lang = "";
  interimResults = false;
  continuous: boolean | undefined;
  maxAlternatives: number | undefined;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onend: (() => void) | null = null;
  constructor() {
    Rec.last = this;
  }
  start() {}
  stop() {}
  abort() {}
}

describe("the listener", () => {
  afterEach(() => vi.unstubAllGlobals());
  const handlers = () => ({ interim: [] as string[], final: [] as string[], onInterim(t: string) { this.interim.push(t); }, onFinal(t: string) { this.final.push(t); }, onError() {}, onEnd() {} });

  it("keeps listening across pauses, asks for several guesses, and uses the Indian-English model", () => {
    vi.stubGlobal("webkitSpeechRecognition", Rec);
    new Listener("en").start(handlers());
    expect(Rec.last!.continuous).toBe(true);
    expect(Rec.last!.maxAlternatives).toBe(5);
    expect(Rec.last!.lang).toBe("en-IN");
    expect(Rec.last!.interimResults).toBe(true);
  });

  it("hands over the best guess for this page, not just the first", () => {
    vi.stubGlobal("webkitSpeechRecognition", Rec);
    const h = handlers();
    new Listener("en", () => hintWords("make it still")).start(h);
    const res = Object.assign([{ transcript: "make it steel", confidence: 0.8 }, { transcript: "make it still", confidence: 0.77 }], { isFinal: true });
    Rec.last!.onresult?.({ resultIndex: 0, results: [res] });
    expect(h.final).toEqual(["make it still"]);
  });

  it("shows the first guess while the engine is still working, and the chosen one once it is sure", () => {
    vi.stubGlobal("webkitSpeechRecognition", Rec);
    const h = handlers();
    new Listener("en", () => hintWords("zoom")).start(h);
    const interim = Object.assign([{ transcript: "zoom", confidence: 0.5 }], { isFinal: false });
    Rec.last!.onresult?.({ resultIndex: 0, results: [interim] });
    expect(h.interim).toEqual(["zoom"]);
    expect(h.final).toEqual([]);
  });
});

describe("telling it to stop listening", () => {
  it.each(["stop listening", "turn off the mic", "mute the microphone", "please stop the mic", "mic off", "you can stop listening to me", "switch off the microphone"])("reads %s", (text) => {
    expect(screenCommand(text)).toEqual({ t: "mic", on: false });
  });
  it("does not mistake a question or a sentence about listening for the command", () => {
    for (const q of ["why do we stop listening to music in class", "is the mic on", "what is a microphone", "I am listening to you"]) expect(screenCommand(q)).toBeNull();
  });
});

describe("the re-rank never overrules an engine that is sure", () => {
  const hints = hintWords("Zoom in", "Left ventricle", "Make it still", "Aorta", "show hide stop explain draw");
  it("keeps a clearly more confident guess even when another guess has page words in it", () => {
    const alts = [
      { text: "what is the weather today", confidence: 0.9 },
      { text: "show hide the aorta", confidence: 0.7 }, // three page words, but the engine is much less sure
    ];
    expect(pickBestAlternative(alts, hints)).toBe("what is the weather today");
  });
});

describe("telling Brownie's own voice from the learner", () => {
  const said = ["The blood leaves the right ventricle through the pulmonary artery.", "Think of the ventricle as a pump."];

  it("drops what is mostly her own words coming back through the mic", () => {
    expect(isEcho("blood leaves the right ventricle through the pulmonary", said)).toBe(true);
    expect(isEcho("think of the ventricle as a pump", said)).toBe(true);
  });

  it("keeps anything the learner really said, including when it shares a few words with hers", () => {
    expect(isEcho("why does the blood go to the lungs", said)).toBe(false);
    expect(isEcho("what is the pulmonary artery", said)).toBe(false);
  });

  it("never judges a very short phrase, so yes, no and a command always get through", () => {
    for (const t of ["yes", "stop listening", "zoom in", "the pump", "think of the ventricle"]) expect(isEcho(t, said)).toBe(false);
  });

  it("does nothing when Brownie has said nothing", () => {
    expect(isEcho("blood leaves the right ventricle", [])).toBe(false);
  });
});

describe("barge-in helpers", () => {
  const said = ["The heart pumps blood around your body."];
  it("treats her own words coming back as an echo, loosely", () => {
    expect(isEchoLoose("heart pumps blood", said)).toBe(true);
    expect(isEchoLoose("what about the lungs", said)).toBe(false);
    expect(isEchoLoose("anything", [])).toBe(false);
  });
  it("recognises a plain interruption", () => {
    expect(isInterrupt("wait, what is that")).toBe(true);
    expect(isInterrupt("Stop")).toBe(true);
    expect(isInterrupt("रुको")).toBe(true);
    expect(isInterrupt("how does the valve work")).toBe(false);
  });
});

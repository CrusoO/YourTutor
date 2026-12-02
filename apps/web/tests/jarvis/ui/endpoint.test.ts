import { describe, expect, it } from "vitest";
import { BEAT, pauseBeat } from "@/lib/jarvis/ui/endpoint";

describe("how long to wait after someone stops talking", () => {
  it("answers a short command or a one-word reply quickly", () => {
    for (const t of ["yes", "no thanks", "zoom in", "stop listening", "hint please", "dark mode"]) expect(pauseBeat(t)).toBe(BEAT.command);
  });

  it("waits longer when the words trail off, so a thinker is not cut off", () => {
    for (const t of ["the answer is", "I think it is because", "so what happens when the", "um", "I was wondering about the", "it goes up and", "what is the"]) expect(pauseBeat(t)).toBe(BEAT.dangling);
  });

  it("goes a little sooner when it sounds like a finished sentence", () => {
    for (const t of ["why is the sky blue?", "explain how a rocket works.", "I do not understand this part."]) expect(pauseBeat(t)).toBe(BEAT.finished);
  });

  it("uses the normal wait for an ordinary unfinished-looking phrase", () => {
    expect(pauseBeat("explain how a rocket works")).toBe(BEAT.normal);
    expect(pauseBeat("a candle at 20 cm from a mirror")).toBe(BEAT.normal);
    expect(pauseBeat("")).toBe(BEAT.normal);
  });

  it("reads Hindi too: a trailing word that wants another word waits, a finished sentence does not", () => {
    expect(pauseBeat("मुझे यह समझ नहीं आया क्योंकि")).toBe(BEAT.dangling);
    expect(pauseBeat("यह चित्र दिखाओ।")).toBe(BEAT.finished);
  });

  it("orders the waits sensibly", () => {
    expect(BEAT.command).toBeLessThan(BEAT.finished);
    expect(BEAT.finished).toBeLessThan(BEAT.normal);
    expect(BEAT.normal).toBeLessThan(BEAT.dangling);
  });
});

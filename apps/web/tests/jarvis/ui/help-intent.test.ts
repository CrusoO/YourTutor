import { describe, expect, it } from "vitest";
import { helpIntent } from "@/lib/jarvis/ui/help-intent";

describe("helpIntent: help asked for in the middle of a lesson", () => {
  it.each(["i dont get it", "I don't understand", "explain simpler", "explain it again", "can you make it easier", "why?", "huh", "this is confusing", "what do you mean"])(
    "reads %j as confusion",
    (t) => expect(helpIntent(t)).toBe("confused"),
  );
  it.each(["give me a hint", "hint please", "help"])("reads %j as a hint request", (t) => expect(helpIntent(t)).toBe("hint"));
  it.each(["i am stuck", "i give up", "no idea", "idk"])("reads %j as stuck", (t) => expect(helpIntent(t)).toBe("stuck"));
  it("never reads a problem, a number or a long message as help", () => {
    expect(helpIntent("A candle is 30 cm in front of a concave mirror")).toBeNull();
    expect(helpIntent("i dont get it but the focal length is 10")).toBeNull();
    expect(helpIntent("what is the capital of france and who is its president now please")).toBeNull();
    expect(helpIntent("what is the capital of france")).toBeNull();
    expect(helpIntent("")).toBeNull();
  });
});

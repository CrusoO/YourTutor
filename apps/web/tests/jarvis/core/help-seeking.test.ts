import { describe, expect, it } from "vitest";
import { FAMILIES } from "@/lib/jarvis/families";
import { copy } from "@/lib/jarvis/copy";
import { routeText } from "@/lib/jarvis/router";

/**
 * A student who says they are lost, without saying on what, gets a kind line that tells them what to do next. It used to get
 * "could not read that as a problem" (or, for "explain simpler", the idea-question hand-off). The text never leaves the device.
 */
const route = (t: string, screen: "ok" | "distress" = "ok") => routeText(t, { screen: () => screen, families: FAMILIES });

describe("help-seeking messages", () => {
  it.each([
    "i dont get it",
    "I don't understand",
    "explain simpler",
    "Explain it again please",
    "i am stuck",
    "im confused",
    "help me",
    "samajh nahi aaya",
    "मुझे समझ नहीं आया",
  ])("%s gets the slow-down line", (text) => {
    const r = route(text);
    expect(r.kind).toBe("unsure");
    expect(r.reason).toBe("help_seeking");
    expect(r.say && copy(r.say)).toMatch(/slow down/);
  });

  it("a real problem is still solved, even when the student says they are stuck", () => {
    const r = route("i am stuck, a ball is dropped from rest and falls for 3 s, how far does it fall");
    expect(r.kind).not.toBe("unsure");
  });

  it("a number in the message keeps the usual reply", () => {
    expect(route("stuck on question 3").reason).not.toBe("help_seeking");
  });

  it("a long message is not swallowed", () => {
    expect(route("i am stuck because the whole chapter about the light and the way it bends makes no sense at all to me").reason).not.toBe("help_seeking");
  });

  it("the safety screen still comes first", () => {
    expect(route("i am confused and want to give up", "distress").kind).toBe("safety");
  });

  it("an idea question is still handed on", () => {
    expect(route("what is refraction").kind).toBe("concept");
  });
});

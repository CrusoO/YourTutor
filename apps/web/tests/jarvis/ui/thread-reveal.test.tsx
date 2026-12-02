import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { historyText, shownText, Thread, type Msg } from "@/components/jarvis/Thread";

afterEach(cleanup);

const reply = (reveal?: number): Msg => ({ id: 2, who: "brownie", text: "One. Two. Three.", lines: ["One.", "Two.", "Three."], reveal });

describe("text that appears as it is spoken", () => {
  it("shows only the sentences the voice has reached, and at least the first", () => {
    expect(shownText(reply(0))).toBe("One.");
    expect(shownText(reply(1))).toBe("One.");
    expect(shownText(reply(2))).toBe("One. Two.");
    expect(shownText(reply(3))).toBe("One. Two. Three.");
    expect(shownText(reply(99))).toBe("One. Two. Three.");
  });
  it("shows the whole text when there is no voice to follow (no reveal count)", () => {
    expect(shownText(reply(undefined))).toBe("One. Two. Three.");
    expect(shownText({ id: 1, who: "brownie", text: "Plain." })).toBe("Plain.");
  });
  it("the thread draws only what has been revealed", () => {
    render(<Thread msgs={[{ id: 1, who: "you", text: "hi" }, reply(2)]} thinking={null} />);
    const box = screen.getByTestId("jv-thread");
    expect(box).toHaveTextContent("One. Two.");
    expect(box).not.toHaveTextContent("Three.");
  });
});

describe("what the model is told Brownie said", () => {
  const cut = (heard?: number): Msg => ({ id: 3, who: "brownie", text: "One. Two. Three.", lines: ["One.", "Two.", "Three."], heard });

  it("is just the text when it was heard to the end, or had no voice", () => {
    expect(historyText(cut(3))).toBe("One. Two. Three.");
    expect(historyText(cut(9))).toBe("One. Two. Three.");
    expect(historyText({ id: 1, who: "brownie", text: "Plain." })).toBe("Plain.");
    expect(historyText(cut(undefined))).toBe("One. Two. Three.");
  });

  it("marks where the learner interrupted, and keeps the rest (they can still read it)", () => {
    expect(historyText(cut(1))).toBe("One. [the learner interrupted here] Two. Three.");
    expect(historyText(cut(2))).toBe("One. Two. [the learner interrupted here] Three.");
  });

  it("marks an interruption before anything was heard", () => {
    expect(historyText(cut(0))).toBe("[the learner interrupted here] One. Two. Three.");
  });
});

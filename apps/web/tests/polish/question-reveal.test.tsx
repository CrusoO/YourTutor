import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Thread, type Msg } from "@/components/jarvis/Thread";
import { isAskingPhase } from "@/lib/jarvis/ui/asking";

afterEach(cleanup);

describe("a question Brownie asks is never revealed word by word", () => {
  it("the phases where the learner has to answer are 'asking' phases; explanations are not", () => {
    for (const p of ["predict", "test", "attempt", "explore"] as const) expect(isAskingPhase(p), p).toBe(true);
    for (const p of ["reveal", "recap", "done"] as const) expect(isAskingPhase(p), p).toBe(false);
  });

  it("an instant line shows its whole text at once while the voice is on, with no hidden words", () => {
    const q: Msg = { id: 2, who: "brownie", text: "Where do you think the image will form? Tap a spot on the axis.", instant: true };
    render(<Thread msgs={[q]} thinking={null} stream={{ on: true, speaking: true }} />);
    const line = screen.getByTestId("jv-line");
    expect(line).toHaveTextContent("Where do you think the image will form? Tap a spot on the axis.");
    expect(line.querySelector("[aria-hidden=true]")).toBeNull();
  });
});

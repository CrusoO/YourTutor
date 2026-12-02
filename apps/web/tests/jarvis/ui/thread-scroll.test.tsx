import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Thread, type Msg } from "@/components/jarvis/Thread";

const msg = (id: number, who: Msg["who"], text: string): Msg => ({ id, who, text });

// jsdom has no layout, so the box's size is given by hand: 1000px of lines in a 400px window
function sized() {
  Object.defineProperty(HTMLElement.prototype, "scrollHeight", { configurable: true, get: () => 1000 });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => 400 });
}
afterEach(() => {
  cleanup();
  // @ts-expect-error restore jsdom's own zero sizes
  delete HTMLElement.prototype.scrollHeight;
  // @ts-expect-error restore jsdom's own zero sizes
  delete HTMLElement.prototype.clientHeight;
});

describe("the thread follows the newest message", () => {
  it("scrolls to the end when a new message arrives, so a long thread never hides the newest reply", () => {
    sized();
    const first = [msg(1, "brownie", "Hello"), msg(2, "you", "Question")];
    const { rerender } = render(<Thread msgs={first} thinking={null} />);
    const box = screen.getByTestId("jv-thread");
    box.scrollTop = 0; // the learner is at the top
    rerender(<Thread msgs={[...first, msg(3, "brownie", "Answer")]} thinking={null} />);
    expect(box.scrollTop).toBe(1000);
  });

  it("also follows when Brownie starts thinking", () => {
    sized();
    const msgs = [msg(1, "brownie", "Hello"), msg(2, "you", "Question")];
    const { rerender } = render(<Thread msgs={msgs} thinking={null} />);
    const box = screen.getByTestId("jv-thread");
    box.scrollTop = 0;
    rerender(<Thread msgs={msgs} thinking="Brownie is thinking..." />);
    expect(box.scrollTop).toBe(1000);
  });
});

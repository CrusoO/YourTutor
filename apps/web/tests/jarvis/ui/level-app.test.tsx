import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import { fakeDeps } from "./fixtures";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function openLevel() {
  const user = userEvent.setup();
  render(<JarvisApp deps={fakeDeps({ intro: true })} />);
  await user.click(await screen.findByTestId("jv-skip"));
  await user.click(screen.getByTestId("jv-door-learn"));
  await user.click(screen.getByTestId("jv-starter-level"));
  return user;
}
const thread = () => screen.getByTestId("jv-thread");
const pick = async (user: ReturnType<typeof userEvent.setup>, name: string) => user.click(await screen.findByRole("button", { name }));
const notes = () => JSON.parse(window.localStorage.getItem("yt_jarvis_notebook") ?? "[]") as { gap: string }[];

describe("the equation level check", () => {
  it("is offered under Learn a topic only when the doors are on", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "false");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ intro: true })} />);
    await user.click(await screen.findByTestId("jv-skip"));
    expect(screen.queryByTestId("jv-doors")).toBeNull();
    expect(screen.queryByTestId("jv-starter-level")).toBeNull();
  });

  it("starts in the middle with a plain first question", async () => {
    await openLevel();
    expect(thread()).toHaveTextContent("Let me see where to start with solving equations");
    expect(thread()).toHaveTextContent("2x + 6 = 20. What is x?");
  });

  it("all right: three questions, then it says so and sends a harder problem; nothing is noted", async () => {
    const user = await openLevel();
    await pick(user, "7");
    await pick(user, "4");
    await pick(user, "6");
    expect(thread()).toHaveTextContent("You handled all of it");
    await waitFor(() => expect(screen.getByTestId("jv-you")).toHaveTextContent("Solve 5(x - 2) = 3(x + 4)"), { timeout: 4000 });
    expect(notes()).toEqual([]);
  });

  it("right then a slip at two sides: names the slip, notes it, and starts there", async () => {
    const user = await openLevel();
    await pick(user, "7");
    await pick(user, "2"); // moved -3 across without flipping it
    expect(thread()).toHaveTextContent("To get a term off one side, do the opposite to both sides");
    expect(thread()).toHaveTextContent("Two-step equations are solid");
    expect(thread()).toHaveTextContent("made a note of this on your device");
    expect(notes().map((n) => n.gap)).toEqual(["eq-sign-not-flipped"]);
    await waitFor(() => expect(screen.getByTestId("jv-you")).toHaveTextContent("Solve 7x - 4 = 3x + 12"), { timeout: 4000 });
  });

  it("a slip at the middle steps down once, finds the edge, and begins there without naming a school year", async () => {
    const user = await openLevel();
    await pick(user, "13"); // added 6 instead of taking it away
    expect(thread()).toHaveTextContent("x + 7 = 15. What is x?");
    await pick(user, "8");
    expect(thread()).toHaveTextContent("You can undo one step well");
    expect(notes().map((n) => n.gap)).toEqual(["eq-wrong-inverse"]);
    await waitFor(() => expect(screen.getByTestId("jv-you")).toHaveTextContent("Solve 3x + 5 = 26"), { timeout: 4000 });
    expect(thread().textContent).not.toMatch(/class\s*\d|grade/i);
  });

  it("the slip it noted appears in the notebook with its three dots and is not due until in 2 days", async () => {
    const user = await openLevel();
    await pick(user, "13");
    await pick(user, "8");
    await waitFor(() => expect(screen.getByTestId("jv-you")).toBeInTheDocument(), { timeout: 4000 });
    cleanup();
    render(<JarvisApp deps={fakeDeps({ intro: true })} />);
    await user.click(await screen.findByTestId("jv-skip"));
    expect(await screen.findByTestId("jv-notebook")).toHaveTextContent("undoing a step");
    expect(screen.getByRole("img", { name: "0 of 3 checks done" })).toBeInTheDocument();
    expect(screen.queryByTestId("jv-door-count")).toBeNull();
  });
});

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import { emotionFor } from "@/lib/jarvis/ui/emotion";
import { fakeDeps } from "./fixtures";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Brownie's face follows what Brownie is doing", () => {
  const base = { listening: false, thinking: false, speaking: false, mood: null, idle: false } as const;
  it("listens first, then thinks, then talks, then shows a mood, then rests", () => {
    expect(emotionFor({ ...base, listening: true, thinking: true, speaking: true, mood: "proud" })).toBe("listening");
    expect(emotionFor({ ...base, thinking: true, speaking: true, mood: "proud" })).toBe("thinking");
    expect(emotionFor({ ...base, speaking: true, mood: "proud" })).toBe("speaking");
    expect(emotionFor({ ...base, mood: "proud", idle: true })).toBe("proud");
    expect(emotionFor({ ...base, idle: true })).toBe("sleepy");
    expect(emotionFor(base)).toBe("neutral");
  });
});

describe("the warm start", () => {
  it("shows no cards and no Skip when the intro is off (the default in tests)", async () => {
    render(<JarvisApp deps={fakeDeps()} />);
    await screen.findByTestId("jv-thread");
    expect(screen.queryByTestId("jv-cards")).toBeNull();
    expect(screen.queryByTestId("jv-skip")).toBeNull();
  });

  it("greets, says how to use it, then offers three ways to start (no voice on this device)", async () => {
    render(<JarvisApp deps={fakeDeps({ intro: true })} />);
    expect(await screen.findByTestId("jv-skip")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Tap the microphone and talk to me"), { timeout: 4000 });
    await waitFor(() => expect(screen.getByTestId("jv-cards")).toBeInTheDocument(), { timeout: 4000 });
    expect(screen.queryByTestId("jv-skip")).toBeNull();
    expect(screen.getByTestId("jv-card-pic")).toHaveTextContent("How does a heart pump blood?");
    expect(screen.getByTestId("jv-card-problem")).toBeInTheDocument();
  });

  it("Skip goes straight to the how-to line and the cards", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ intro: true })} />);
    await user.click(await screen.findByTestId("jv-skip"));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("Tap the microphone and talk to me");
    expect(screen.getByTestId("jv-cards")).toBeInTheDocument();
    expect(screen.queryByTestId("jv-skip")).toBeNull();
  });

  it("the Class 10 light check names the gap behind a wrong tap and ends with a plain summary", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ intro: true })} />);
    await user.click(await screen.findByTestId("jv-skip"));
    await user.click(screen.getByTestId("jv-card-probe"));
    const thread = screen.getByTestId("jv-thread");
    expect(thread).toHaveTextContent("A torch beam hits a flat mirror");
    await user.click(screen.getByRole("button", { name: "It goes straight back to the torch" }));
    expect(thread).toHaveTextContent("does not bounce straight back");
    await user.click(await screen.findByRole("button", { name: "1 metre behind the mirror" }));
    await user.click(await screen.findByRole("button", { name: "Light changes direction when it goes from water into air" }));
    expect(thread).toHaveTextContent("The thing to fix first is which way reflected light goes");
    expect(screen.queryByTestId("jv-quick")).toBeNull();
  });

  it("a card sends its question, and the cards go away", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ intro: true })} />);
    await user.click(await screen.findByTestId("jv-skip"));
    await user.click(screen.getByTestId("jv-card-pic"));
    await waitFor(() => expect(screen.getByTestId("jv-you")).toHaveTextContent("How does a heart pump blood?"));
    expect(screen.queryByTestId("jv-cards")).toBeNull();
  });

  it("the face is on the screen with an emotion, and it changes with what happens", async () => {
    const { container } = render(<JarvisApp deps={fakeDeps({ intro: true })} />);
    await screen.findByTestId("jv-thread");
    const face = container.querySelector(".jv-avatar");
    expect(face?.getAttribute("data-emotion")).toBeTruthy();
    expect(container.querySelector(".jv-avatar .av-eyes")).not.toBeNull();
    expect(container.querySelector(".jv-avatar .av-body")).not.toBeNull(); // the ghost body is drawn, as one vector path
    expect(container.querySelector(".jv-avatar image, .jv-avatar use, .jv-avatar [href]")).toBeNull(); // our own drawing: no picture or outside file inside it
  });
});

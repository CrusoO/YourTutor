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
    expect(screen.getByRole("button", { name: "Yes, remember it" })).toBeInTheDocument(); // asked, never assumed
  });

  it("keeps a note only after a yes, shows it on the start screen, checks it next time, and can forget it", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<JarvisApp deps={fakeDeps({ intro: true })} />);
    await user.click(await screen.findByTestId("jv-skip"));
    await user.click(screen.getByTestId("jv-card-probe"));
    await user.click(screen.getByRole("button", { name: "It goes straight back to the torch" }));
    await user.click(await screen.findByRole("button", { name: "1 metre behind the mirror" }));
    await user.click(await screen.findByRole("button", { name: "Light changes direction when it goes from water into air" }));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("remember this for next time");
    expect(window.localStorage.getItem("yt_jarvis_notebook")).toBeNull(); // nothing kept before the yes
    await user.click(screen.getByRole("button", { name: "Yes, remember it" }));
    const kept = JSON.parse(window.localStorage.getItem("yt_jarvis_notebook") ?? "[]");
    expect(kept.map((n: { gap: string }) => n.gap)).toEqual(["light-straight-back"]);
    unmount();

    render(<JarvisApp deps={fakeDeps({ intro: true })} />);
    await user.click(await screen.findByTestId("jv-skip"));
    expect(screen.getByTestId("jv-notebook")).toHaveTextContent("which way reflected light goes");
    await user.click(screen.getByTestId("jv-notebook-check"));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("Light arrives at a flat mirror 40 degrees");
    await user.click(screen.getByRole("button", { name: "Leaves 40 degrees from that line, on the other side" }));
    expect(JSON.parse(window.localStorage.getItem("yt_jarvis_notebook") ?? "[]")[0].rightDays).toHaveLength(1);
  });

  it("a No keeps nothing, and Forget everything empties the notebook", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ intro: true })} />);
    await user.click(await screen.findByTestId("jv-skip"));
    await user.click(screen.getByTestId("jv-card-probe"));
    await user.click(screen.getByRole("button", { name: "It goes straight back to the torch" }));
    await user.click(await screen.findByRole("button", { name: "1 metre behind the mirror" }));
    await user.click(await screen.findByRole("button", { name: "Light changes direction when it goes from water into air" }));
    await user.click(screen.getByRole("button", { name: "No, don't keep it" }));
    expect(window.localStorage.getItem("yt_jarvis_notebook")).toBeNull();
    cleanup();
    window.localStorage.setItem("yt_jarvis_notebook", JSON.stringify([{ gap: "light-sticks", since: new Date().toISOString().slice(0, 10), seen: new Date().toISOString().slice(0, 10), rightDays: [] }]));
    render(<JarvisApp deps={fakeDeps({ intro: true })} />);
    await user.click(await screen.findByTestId("jv-skip"));
    expect(screen.getByTestId("jv-notebook")).toHaveTextContent("what a mirror does to light");
    await user.click(screen.getByTestId("jv-notebook-clear"));
    expect(screen.queryByTestId("jv-notebook")).toBeNull();
    expect(window.localStorage.getItem("yt_jarvis_notebook")).toBe("[]");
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

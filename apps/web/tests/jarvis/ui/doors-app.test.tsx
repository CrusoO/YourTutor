import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import { fakeDeps } from "./fixtures";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

const today = () => new Date().toISOString().slice(0, 10);

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function openHome(deps = fakeDeps({ intro: true })) {
  const user = userEvent.setup();
  render(<JarvisApp deps={deps} />);
  await user.click(await screen.findByTestId("jv-skip"));
  return user;
}

describe("the three doors (switch NEXT_PUBLIC_JARVIS_DOORS)", () => {
  it("is off unless the switch is exactly true: the three cards stay and there are no doors", async () => {
    await openHome();
    expect(screen.getByTestId("jv-cards")).toBeInTheDocument();
    expect(screen.queryByTestId("jv-doors")).toBeNull();
    cleanup();
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "yes");
    await openHome();
    expect(screen.queryByTestId("jv-doors")).toBeNull();
  });

  it("when on, shows exactly three doors in place of the cards", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    await openHome();
    expect(screen.getByTestId("jv-doors")).toBeInTheDocument();
    expect(screen.getByTestId("jv-door-stuck")).toHaveTextContent("Help me with a question");
    expect(screen.getByTestId("jv-door-learn")).toHaveTextContent("Learn a topic");
    expect(screen.getByTestId("jv-door-checkins")).toHaveTextContent("Check what stuck");
    expect(screen.getByTestId("jv-doors").querySelectorAll("li")).toHaveLength(3);
    expect(screen.queryByTestId("jv-card-pic")).toBeNull();
  });

  it("I'm stuck: says one try first, then a hint, and puts the cursor in the box. It sends nothing", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    const deps = fakeDeps({ intro: true });
    const user = await openHome(deps);
    await user.click(screen.getByTestId("jv-door-stuck"));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("Have one try first");
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("a hint, not the answer");
    expect(screen.queryByTestId("jv-you")).toBeNull();
    expect(screen.queryByTestId("jv-doors")).toBeNull();
    expect(screen.getByRole("textbox")).toHaveFocus();
  });

  it("Learn a topic: shows the topic examples and the light check, and the light check starts", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    const user = await openHome();
    await user.click(screen.getByTestId("jv-door-learn"));
    expect(screen.getByTestId("jv-starters")).toBeInTheDocument();
    await user.click(screen.getByTestId("jv-starter-probe"));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("A torch beam hits a flat mirror");
  });

  it("Check-ins with nothing kept: says plainly that nothing is waiting, and why", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    const user = await openHome();
    expect(screen.queryByTestId("jv-door-count")).toBeNull();
    await user.click(screen.getByTestId("jv-door-checkins"));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("Nothing is waiting yet");
  });

  it("Check-ins with a note kept on this device: shows the count and starts that quick check", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    window.localStorage.setItem("yt_jarvis_notebook", JSON.stringify([{ gap: "light-straight-back", since: today(), seen: today(), rightDays: [] }]));
    const user = await openHome();
    await waitFor(() => expect(screen.getByTestId("jv-door-count")).toHaveTextContent("1 waiting")); // a pill of its own: the small label above a card is hidden on phones
    await user.click(screen.getByTestId("jv-door-checkins"));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("Light arrives at a flat mirror 40 degrees");
  });
});

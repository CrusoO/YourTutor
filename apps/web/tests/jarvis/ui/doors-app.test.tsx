import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import { fakeDeps } from "./fixtures";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const today = () => daysAgo(0);
const seed = (notes: { gap: string; since: string; seen: string; rightDays: string[] }[]) => window.localStorage.setItem("yt_jarvis_notebook", JSON.stringify(notes));
const RIGHT = "Leaves 40 degrees from that line, on the other side";
const WRONG = "Goes back along the path it came";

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

  it("Check-ins with a check that is due: shows the count and starts that quick check", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    seed([{ gap: "light-straight-back", since: daysAgo(2), seen: daysAgo(2), rightDays: [] }]);
    const user = await openHome();
    await waitFor(() => expect(screen.getByTestId("jv-door-count")).toHaveTextContent("1 waiting")); // a pill of its own: the small label above a card is hidden on phones
    await user.click(screen.getByTestId("jv-door-checkins"));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("Light arrives at a flat mirror 40 degrees");
  });

  it("an idea noticed today is not due: no count, the door says what is next, and the map shows 0 of 3", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    seed([{ gap: "light-straight-back", since: today(), seen: today(), rightDays: [] }]);
    const user = await openHome();
    await waitFor(() => expect(screen.getByTestId("jv-notebook")).toBeInTheDocument());
    expect(screen.queryByTestId("jv-door-count")).toBeNull();
    expect(screen.getByRole("img", { name: "0 of 3 checks done" })).toBeInTheDocument();
    expect(screen.getByTestId("jv-note-progress")).toHaveTextContent("Next check in 2 days");
    await user.click(screen.getByTestId("jv-door-checkins"));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("Nothing is due today. Next up: which way reflected light goes. Next check in 2 days.");
  });

  it("a right answer on the day it is due counts as check 1 of 3 and sets the next check for 7 days", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    seed([{ gap: "light-straight-back", since: daysAgo(2), seen: daysAgo(2), rightDays: [] }]);
    const user = await openHome();
    await waitFor(() => expect(screen.getByTestId("jv-door-count")).toBeInTheDocument());
    await user.click(screen.getByTestId("jv-door-checkins"));
    await user.click(screen.getByRole("button", { name: RIGHT }));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("That is check 1 of 3 done. Next check in 7 days.");
    const kept = JSON.parse(window.localStorage.getItem("yt_jarvis_notebook") ?? "[]");
    expect(kept[0].rightDays).toEqual([today()]);
  });

  it("a right answer practised too early is welcomed but does not count", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    seed([{ gap: "light-straight-back", since: today(), seen: today(), rightDays: [] }]);
    const user = await openHome();
    await user.click(await screen.findByTestId("jv-notebook-check"));
    await user.click(screen.getByRole("button", { name: RIGHT }));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("It does not count yet");
    expect(JSON.parse(window.localStorage.getItem("yt_jarvis_notebook") ?? "[]")[0].rightDays).toEqual([]);
  });

  it("a wrong answer says it will ask again in 2 days and sets the idea back", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    seed([{ gap: "light-straight-back", since: daysAgo(9), seen: daysAgo(7), rightDays: [daysAgo(7)] }]);
    const user = await openHome();
    await waitFor(() => expect(screen.getByTestId("jv-door-count")).toBeInTheDocument());
    await user.click(screen.getByTestId("jv-door-checkins"));
    await user.click(screen.getByRole("button", { name: WRONG }));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("I will ask again in 2 days");
    expect(JSON.parse(window.localStorage.getItem("yt_jarvis_notebook") ?? "[]")[0].rightDays).toEqual([]);
  });

  it("the third right check sorts the idea and it moves to the sorted list", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    seed([{ gap: "light-straight-back", since: daysAgo(40), seen: daysAgo(30), rightDays: [daysAgo(39), daysAgo(30)] }]);
    const user = await openHome();
    await waitFor(() => expect(screen.getByTestId("jv-door-count")).toBeInTheDocument());
    await user.click(screen.getByTestId("jv-door-checkins"));
    await user.click(screen.getByRole("button", { name: RIGHT }));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("all three checks");
    cleanup();
    await openHome();
    expect(await screen.findByTestId("jv-sorted")).toHaveTextContent("which way reflected light goes");
    expect(screen.queryByTestId("jv-door-count")).toBeNull();
  });

  it("with the doors off the older rule stays: a same-day right answer still counts", async () => {
    seed([{ gap: "light-straight-back", since: today(), seen: today(), rightDays: [] }]);
    const user = await openHome();
    await user.click(await screen.findByTestId("jv-notebook-check"));
    await user.click(screen.getByRole("button", { name: RIGHT }));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("one step towards sorting it for good");
    expect(JSON.parse(window.localStorage.getItem("yt_jarvis_notebook") ?? "[]")[0].rightDays).toEqual([today()]);
    expect(screen.queryByTestId("jv-note-progress")).toBeNull();
  });
});

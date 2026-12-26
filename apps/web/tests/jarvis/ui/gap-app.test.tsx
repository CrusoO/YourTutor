import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import { defaultDeps } from "@/components/jarvis/defaultDeps";
import { fakeAsk } from "@/lib/jarvis/askFake";
import { fakeDraw } from "@/lib/jarvis/drawFake";
import type { Route } from "@/lib/jarvis/types";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
});
afterEach(cleanup);

const concept: Route = { kind: "concept", reason: "no_family" };
const unsure: Route = { kind: "unsure", reason: "no_family" };
const typeIt = async (user: ReturnType<typeof userEvent.setup>, text: string) => user.type(await screen.findByLabelText(/type your problem/i), `${text}{Enter}`);

describe("a topic we have not drawn yet is said honestly, never drawn as a guess", () => {
  it("says it has not drawn the topic, offers words, and does not offer to draw it (and sends nothing)", async () => {
    const draw = fakeDraw(), words = fakeAsk();
    const user = userEvent.setup();
    render(<JarvisApp deps={{ ...defaultDeps(), answer: undefined, route: () => concept, ask: words, draw }} />);
    await typeIt(user, "how does a nephron work");
    expect(await screen.findByText(/I have not drawn the nephron and urine formation yet, and I will not draw a guess in its place/)).toBeInTheDocument();
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("only after it has been built and checked against the real structure");
    expect(screen.queryByRole("button", { name: "Draw it for me" })).toBeNull();
    expect(screen.getByRole("button", { name: "Explain it in words" })).toBeInTheDocument();
    expect(draw.calls).toEqual([]);
    expect(words.calls).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Explain it in words" }));
    expect(words.calls).toEqual(["how does a nephron work"]); // words only, after the tap
  });

  it("works for a short topic word that the problem reader did not understand", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={{ ...defaultDeps(), answer: undefined, route: () => unsure, ask: fakeAsk(), draw: fakeDraw() }} />);
    await typeIt(user, "nephron");
    expect(await screen.findByText(/I have not drawn the nephron and urine formation yet/)).toBeInTheDocument();
  });

  it("'Tell the team' sends only the topic id, after the tap, and then goes away", async () => {
    const sent: string[] = [];
    const user = userEvent.setup();
    render(<JarvisApp deps={{ ...defaultDeps(), answer: undefined, route: () => concept, ask: fakeAsk(), draw: fakeDraw(), requestTopic: async (id) => (sent.push(id), true) }} />);
    await typeIt(user, "how does a nephron work, my name is Asha");
    const button = await screen.findByRole("button", { name: "Tell the team I want this" });
    expect(sent).toEqual([]);
    await user.click(button);
    await waitFor(() => expect(sent).toEqual(["bio.excretion.nephron"])); // an id from the list; none of what was typed
    expect(await screen.findByText(/Only the name of the topic was sent, nothing you typed/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tell the team I want this" })).toBeNull();
    expect(JSON.stringify(sent)).not.toMatch(/Asha|nephron work/);
  });

  it("says so honestly when the team cannot be reached, and offers no button when no way to reach them is wired", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<JarvisApp deps={{ ...defaultDeps(), answer: undefined, route: () => concept, ask: fakeAsk(), requestTopic: async () => false }} />);
    await typeIt(user, "what is the human ear");
    await user.click(await screen.findByRole("button", { name: "Tell the team I want this" }));
    expect(await screen.findByText(/could not reach the team just now/)).toBeInTheDocument();
    unmount();
    render(<JarvisApp deps={{ ...defaultDeps(), answer: undefined, route: () => concept, ask: fakeAsk() }} />);
    await typeIt(user, "what is the human ear");
    await screen.findByText(/I have not drawn the human ear yet/);
    expect(screen.queryByRole("button", { name: "Tell the team I want this" })).toBeNull();
  }, 40000);

  it("changes nothing for a question that is not about an undrawn topic: the drawing is still offered", async () => {
    const draw = fakeDraw();
    const user = userEvent.setup();
    render(<JarvisApp deps={{ ...defaultDeps(), answer: undefined, route: () => concept, ask: fakeAsk(), draw }} />);
    await typeIt(user, "why is the sky blue");
    expect(await screen.findByRole("button", { name: "Draw it for me" })).toBeInTheDocument();
    expect(screen.queryByText(/I have not drawn/)).toBeNull();
  });
});

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import { defaultDeps } from "@/components/jarvis/defaultDeps";
import { fakeAsk } from "@/lib/jarvis/askFake";
import { fakeDraw } from "@/lib/jarvis/drawFake";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
});
afterEach(cleanup);

type User = ReturnType<typeof userEvent.setup>;
const thread = () => screen.getByTestId("jv-thread");

/** Types an equation, confirms how Brownie read it, and waits for the answer box. */
async function startEquation(text = "Solve 3x + 5 = 26") {
  const user = userEvent.setup();
  render(<JarvisApp deps={{ ...defaultDeps(), ask: fakeAsk(), draw: fakeDraw() }} />);
  await user.type(await screen.findByLabelText(/type your problem/i), `${text}{Enter}`);
  await user.click(await screen.findByRole("button", { name: "Yes, that is right" }));
  await waitFor(() => expect(thread()).toHaveTextContent("What value of x makes it true"), { timeout: 8000 });
  return user;
}
const answer = async (user: User, value: string) => user.type(await screen.findByLabelText(/your answer/i), `${value}{Enter}`);

describe("the help ladder on screen", () => {
  it("each tap of 'I am still stuck' gives a smaller step, never the answer, and the last one says it will show the worked answer", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    const user = await startEquation();
    await user.click(screen.getByRole("button", { name: "I am still stuck" }));
    expect(thread()).toHaveTextContent("Look at what is done to the letter");
    await user.click(screen.getByRole("button", { name: "I am still stuck" }));
    expect(thread()).toHaveTextContent("Try this first move: Subtract 5 from both sides");
    expect(thread().textContent).not.toMatch(/x = 7\b/);
    expect(screen.getByRole("button", { name: "Show me the worked answer" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show me the worked answer" }));
    expect(thread()).toHaveTextContent("That was a lot of help, and that is completely fine");
  });

  it("typing 'hint' in the answer box uses the ladder too", async () => {
    const user = await startEquation();
    await answer(user, "hint");
    expect(thread()).toHaveTextContent("Look at what is done to the letter");
  });
});

describe("'How sure are you?' before the first answer (doors switch)", () => {
  it("is not shown when the switch is off", async () => {
    await startEquation();
    expect(screen.queryByTestId("jv-sure")).toBeNull();
  });

  it("very sure and wrong: Brownie says so, kindly, once", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    const user = await startEquation();
    await user.click(screen.getByTestId("jv-sure-very"));
    expect(screen.getByTestId("jv-sure-very")).toHaveAttribute("aria-pressed", "true");
    await answer(user, "9");
    await waitFor(() => expect(thread()).toHaveTextContent("You felt very sure, and this one slipped"));
    expect(screen.queryByTestId("jv-sure")).toBeNull(); // asked once per lesson
  });

  it("only guessing and right: 'you know more than you think'", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    const user = await startEquation();
    await user.click(screen.getByTestId("jv-sure-guess"));
    await answer(user, "7");
    await waitFor(() => expect(thread()).toHaveTextContent("You said you were only guessing, and you got it"));
  });

  it("is optional, and 'fairly sure' or no tap says nothing extra", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_DOORS", "true");
    const user = await startEquation();
    await answer(user, "9"); // no tap at all
    await waitFor(() => expect(thread()).toHaveTextContent("Not quite"));
    expect(thread().textContent).not.toMatch(/felt very sure|only guessing/);
  });
});

import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import type { AnswerData, AnswerFn, AnswerResult } from "@/lib/jarvis/answer-types";
import { fakeDeps, s } from "./fixtures";

vi.mock("@/lib/jarvis/copy", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/lib/jarvis/copy")>();
  const { TEST_COPY } = await import("./fixtures");
  return { ...o, copy: (say: import("@/lib/jarvis/types").Say) => o.copy(say, { ...o.copyTables(), ...TEST_COPY }) };
});
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

const concept = { kind: "concept" as const, reason: "concept", say: s("t.hello") };
const noFamily = { kind: "unsure" as const, reason: "no_family", say: s("t.hello") };
const data: AnswerData = {
  nudge: "What happens to sunlight when it meets the air?",
  answer: "Blue light scatters most, so the sky looks blue.",
  steps: [
    { say: "Sunlight holds every colour.", value: null },
    { say: "The current is 3 A.", value: "3 A", setup: "12 V ÷ 4 ohm = 3 A" },
  ],
  checkQuestion: "Why is the sunset red?",
  followUps: ["Why is the sunset red?"],
  topic: "scattering of light",
  unchecked: false,
};
const ok = (over: Partial<AnswerData> = {}): AnswerResult => ({ ok: true, data: { ...data, ...over } });
const fakeAnswer = (result: AnswerResult = ok()) => vi.fn<AnswerFn>(async () => result);

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
});
afterEach(cleanup);

const type = async (user: ReturnType<typeof userEvent.setup>, text: string) => user.type(await screen.findByLabelText(/type your problem/i), `${text}{Enter}`);

describe("the answer lane: ask before telling", () => {
  it("sends an idea question to the answer lane with no button, and shows the nudge first", async () => {
    const answer = fakeAnswer();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer })} />);
    await type(user, "why is the sky blue");
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(1));
    expect(answer.mock.calls[0][0]).toBe("why is the sky blue");
    const thread = await screen.findByTestId("jv-thread");
    await waitFor(() => expect(thread).toHaveTextContent("What happens to sunlight when it meets the air?"));
    expect(screen.queryByRole("button", { name: "Ask Brownie" })).toBeNull(); // no tap to send
    expect(thread).not.toHaveTextContent("Blue light scatters most"); // the answer waits behind the reveal
    expect(await screen.findByRole("button", { name: "Show the answer" })).toBeInTheDocument();
  });

  it("routes a question no family can read (no_family) to the answer lane", async () => {
    const answer = fakeAnswer();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => noFamily, answer })} />);
    await type(user, "a ball is thrown at 20 m/s at 30 degrees, how far does it go");
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(1));
  });

  it("the reveal shows the checked answer and the steps, a check question, and the follow-ups", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer: fakeAnswer() })} />);
    await type(user, "why is the sky blue");
    await user.click(await screen.findByRole("button", { name: "Show the answer" }));
    const thread = screen.getByTestId("jv-thread");
    await waitFor(() => expect(thread).toHaveTextContent("Blue light scatters most, so the sky looks blue."));
    expect(thread).toHaveTextContent("The current is 3 A.");
    expect(thread).toHaveTextContent("Why is the sunset red?");
    expect(thread).toHaveTextContent("I set this up as 12 V ÷ 4 ohm = 3 A.");
    expect(thread).not.toHaveTextContent(/worked out by code|checked by code|verified/i); // no line claims the numbers are verified
    expect(await screen.findByRole("button", { name: "Why is the sunset red?" })).toBeInTheDocument();
  });

  it("when the numbers could not be checked, no answer line is shown, only the set-up", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer: fakeAnswer(ok({ answer: "", unchecked: true, checkQuestion: null, steps: [{ say: "Use I = V / R.", value: null }] })) })} />);
    await type(user, "two 4 ohm resistors in series with 12 V, what is the current");
    await user.click(await screen.findByRole("button", { name: "Show the answer" }));
    const thread = screen.getByTestId("jv-thread");
    await waitFor(() => expect(thread).toHaveTextContent("I could not check the numbers for this one. Here is how to set it up."));
    expect(thread).toHaveTextContent("Use I = V / R.");
  });

  it("'I will try first' keeps the answer hidden and invites the learner to try", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer: fakeAnswer() })} />);
    await type(user, "what is a mole");
    await user.click(await screen.findByRole("button", { name: "I will try first" }));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Take your time"));
    expect(screen.getByTestId("jv-thread")).not.toHaveTextContent("Blue light scatters most");
  });

  it("a guest sees the sign-up line", async () => {
    const answer = fakeAnswer({ ok: false, reason: "signup" });
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer })} />);
    await type(user, "why is the sky blue");
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Sign up to ask Brownie anything."));
  });

  it("the safety screen runs before any answer call", async () => {
    const answer = fakeAnswer();
    const user = userEvent.setup();
    const safe = { kind: "safety" as const, reason: "distress", say: s("t.safe"), helplineShown: true };
    render(<JarvisApp deps={fakeDeps({ route: () => safe, answer })} />);
    await type(user, "i want to end it all");
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Please talk to someone you trust."));
    expect(answer).not.toHaveBeenCalled();
  });

  it("a distress reply from the server shows the helplines it sends, not only the words that point to them", async () => {
    const line = { id: "mh1", kind: "mental_health", name: "Test Line", number: "00000", hours: "24x7", verified: true };
    const message = "You are not alone. Please call one of the helplines below.";
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer: fakeAnswer({ ok: false, reason: "said", message, helplines: [line] }) })} />);
    await type(user, "why is the sky blue");
    const lines = await screen.findByTestId("helplines");
    expect(lines).toHaveTextContent("Test Line");
    expect(lines).toHaveTextContent("00000");
    expect(screen.getByTestId("jv-thread")).toHaveTextContent(message);
  });

  it("a refusal with no helplines shows none", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer: fakeAnswer({ ok: false, reason: "said", message: "I cannot help with that." }) })} />);
    await type(user, "why is the sky blue");
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("I cannot help with that."));
    expect(screen.queryByTestId("helplines")).toBeNull();
  });

  it("a problem a device family can solve never calls the answer lane", async () => {
    const answer = fakeAnswer();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ answer })} />);
    await type(user, "a candle 20 cm from a mirror");
    await screen.findByRole("button", { name: "Yes, that is right" });
    expect(answer).not.toHaveBeenCalled();
  });

  it("the cap result shows a calm line and no dead end", async () => {
    const message = "You have asked a lot today. Let's try one with numbers I can check here, or a practice question.";
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer: fakeAnswer({ ok: false, reason: "limit", message }) })} />);
    await type(user, "why is the sky blue");
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent(message));
    expect(screen.getByLabelText(/type your problem/i)).toBeInTheDocument(); // the learner can type again
  });

  it("a failed call offers Try again and the retry asks again", async () => {
    const answer = vi.fn<AnswerFn>().mockResolvedValueOnce({ ok: false, reason: "error" }).mockResolvedValueOnce(ok());
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer })} />);
    await type(user, "why is the sky blue");
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("button", { name: "Show the answer" })).toBeInTheDocument();
  });

  it("no AI mark or unchecked tag is shown with an answer", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer: fakeAnswer() })} />);
    await type(user, "why is the sky blue");
    await user.click(await screen.findByRole("button", { name: "Show the answer" }));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Blue light"));
    const page = document.body.textContent ?? "";
    expect(page).not.toMatch(/written by (brownie's )?ai|not checked|not yet checked|ai tutor|unreviewed/i);
  });

  it("the line under the box says only that words are read on this device first", async () => {
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer: fakeAnswer() })} />);
    expect(await screen.findByText("Your words are read on this device first.")).toBeInTheDocument();
    expect(screen.queryByText(/Nothing is sent anywhere unless you say yes/)).toBeNull();
  });
});

describe("sign-up, agreement and report", () => {
  const assign = vi.fn();
  beforeEach(() => {
    assign.mockReset();
    vi.stubGlobal("location", { ...window.location, assign });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("a guest gets a Sign up button that goes to the sign-in page, and nothing is posted", async () => {
    const answer = fakeAnswer({ ok: false, reason: "signup" });
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer })} />);
    await type(user, "why is the sky blue");
    await user.click(await screen.findByRole("button", { name: "Sign up" }));
    expect(assign).toHaveBeenCalledWith("/login");
  });

  it("a signed-in learner without the agreement item gets a different line and an agreement button", async () => {
    const answer = fakeAnswer({ ok: false, reason: "agreement" });
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer })} />);
    await type(user, "why is the sky blue");
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent(/agreement/i));
    expect(screen.getByTestId("jv-thread")).not.toHaveTextContent("Sign up to ask Brownie anything.");
    await user.click(await screen.findByRole("button", { name: "Open the agreement" }));
    expect(assign).toHaveBeenCalledWith("/agreement");
  });

  it("after the reveal, Report a mistake opens reason chips with no text box, and sends the code only", async () => {
    const report = vi.fn(async () => true);
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer: fakeAnswer(), report })} />);
    await type(user, "why is the sky blue");
    await user.click(await screen.findByRole("button", { name: "Show the answer" }));
    await user.click(await screen.findByRole("button", { name: "Report a mistake" }));
    expect(screen.getByRole("button", { name: "A number is wrong" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /what was wrong|tell us|reason/i })).toBeNull();
    await user.click(screen.getByRole("button", { name: "A number is wrong" }));
    expect(report).toHaveBeenCalledWith("wrong_number");
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Nothing you typed was sent"));
    expect(screen.queryByRole("button", { name: "Report a mistake" })).toBeNull();
  });

  it("Report a mistake is not offered before the reveal", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer: fakeAnswer(), report: vi.fn() })} />);
    await type(user, "why is the sky blue");
    await screen.findByRole("button", { name: "Show the answer" });
    expect(screen.queryByRole("button", { name: "Report a mistake" })).toBeNull();
  });

  it("a trimmed answer (numbers_unchecked with an answer) still shows the answer", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, answer: fakeAnswer(ok({ unchecked: true })) })} />);
    await type(user, "why is the sky blue");
    await user.click(await screen.findByRole("button", { name: "Show the answer" }));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Blue light scatters most"));
  });
});

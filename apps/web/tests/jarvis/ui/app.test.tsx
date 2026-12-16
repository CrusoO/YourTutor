import { act, cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import { fakeDeps, s } from "./fixtures";

vi.mock("@/lib/jarvis/copy", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/lib/jarvis/copy")>();
  const { TEST_COPY } = await import("./fixtures");
  return { ...o, copy: (say: import("@/lib/jarvis/types").Say) => o.copy(say, { ...o.copyTables(), ...TEST_COPY }) };
});
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

configure({ asyncUtilTimeout: 4000 });
vi.setConfig({ testTimeout: 20000 }); // these walk whole conversations with real typing, which is slow when the machine is busy

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type User = ReturnType<typeof userEvent.setup>;

async function typeAndSend(user: User, text: string) {
  await user.type(await screen.findByLabelText(/type your problem|your answer/i), `${text}{Enter}`);
}
const line = () => screen.getByTestId("jv-line");
const openMenu = async (user: User) => {
  const more = screen.getByRole("button", { name: "More" });
  if (more.getAttribute("aria-expanded") !== "true") await user.click(more);
};
const yes = (user: User) => screen.findByRole("button", { name: "Yes, that is right" }).then((b) => user.click(b));

// ---- fake browser speech ----
class FakeRec {
  static all: FakeRec[] = [];
  lang = "";
  interimResults = false;
  onresult: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  onend: (() => void) | null = null;
  started = false;
  constructor() {
    FakeRec.all.push(this);
  }
  start() {
    this.started = true;
  }
  stop() {
    this.onend?.();
  }
  abort() {}
}
const heard = (text: string, isFinal = true) => ({ resultIndex: 0, results: [Object.assign([{ transcript: text }], { isFinal })] });
const latestRec = () => FakeRec.all[FakeRec.all.length - 1];

type Utt = { text: string; lang: string; onend: (() => void) | null; onerror: (() => void) | null };
function stubSpeech(): Utt[] {
  const spoken: Utt[] = [];
  vi.stubGlobal("speechSynthesis", { speak: (u: Utt) => spoken.push(u), cancel: vi.fn() });
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      lang = "";
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public text: string) {}
    },
  );
  return spoken;
}
function stubMic() {
  FakeRec.all = [];
  vi.stubEnv("NEXT_PUBLIC_JARVIS_LISTEN", "true");
  vi.stubGlobal("SpeechRecognition", FakeRec);
}

describe("conversation thread", () => {
  it("starts blank, reads the problem back, and plays the lesson", async () => {
    const user = userEvent.setup();
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    expect(line()).toHaveTextContent(/Hi, I am Brownie/);
    expect(screen.getByRole("button", { name: "Maths" })).not.toHaveFocus(); // nothing is pre-selected on the first hello
    await typeAndSend(user, "a candle 20 cm from a mirror");
    await waitFor(() => expect(line()).toHaveTextContent("I read: a candle 20 cm from a mirror."));
    expect(screen.getByTestId("jv-you")).toHaveTextContent("a candle 20 cm from a mirror");
    await user.click(screen.getByText("How I read it"));
    expect(screen.getByText("Read 20 cm as the candle distance.")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Yes, that is right" }));
    expect(line()).toHaveTextContent("Where will it form?");
    const zone = within(screen.getByTestId("jv-figure")).getByRole("button", { name: "Zone A" });
    zone.focus();
    await user.keyboard("{Enter}");
    expect(line()).toHaveTextContent("Here is why");
    expect(screen.getByText("Parallel rays meet at F")).toBeInTheDocument();
    expect(within(screen.getByLabelText("Numbers")).getByText("30 cm")).toBeInTheDocument();
    await waitFor(() => expect(line()).toHaveTextContent("Move the candle"));
    expect(deps.learnerFake.saved.length).toBeGreaterThan(0);
  });

  it("keeps every turn on screen as messages, in a log that screen readers hear once", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    const log = screen.getByRole("log", { name: "Conversation" });
    expect(log).toHaveAttribute("aria-live", "polite");
    expect(log).toHaveAttribute("aria-relevant", "additions");
    await typeAndSend(user, "a candle");
    await yes(user);
    await user.click(within(screen.getByTestId("jv-figure")).getByRole("button", { name: "Zone A" }));
    await waitFor(() => expect(line()).toHaveTextContent("Move the candle"));
    const text = log.textContent ?? "";
    for (const part of ["Hi, I am Brownie", "I read: a candle", "Where will it form?", "Here is why", "Move the candle"]) expect(text).toContain(part);
    expect(within(log).getByTestId("jv-you")).toHaveTextContent("a candle");
    // only the newest Brownie line carries the test id
    expect(screen.getAllByTestId("jv-line")).toHaveLength(1);
  });

  it("turns used quick replies into a short echo", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "x");
    const quick = await screen.findByTestId("jv-quick");
    expect(within(quick).getByRole("button", { name: "Yes, that is right" })).toBeInTheDocument();
    await user.click(within(quick).getByRole("button", { name: "Yes, that is right" }));
    expect(screen.queryByRole("button", { name: "Yes, that is right" })).toBeNull();
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("You chose: Yes, that is right");
    // tapping a zone in the figure is a quick reply too
    await user.click(within(screen.getByTestId("jv-figure")).getByRole("button", { name: "Zone B" }));
    expect(screen.getAllByTestId("jv-echo").map((e) => e.textContent)).toEqual(["You chose: Yes, that is right", "You chose: Zone B"]);
  });

  it("drags the candle with the keyboard, shows hints, the band, and the win", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "x");
    await yes(user);
    await user.click(within(screen.getByTestId("jv-figure")).getByRole("button", { name: "Zone B" }));
    await waitFor(() => expect(line()).toHaveTextContent("Move the candle"));
    const handle = screen.getByRole("slider", { name: "Candle position" });
    expect(handle).toHaveAttribute("aria-valuenow", "0.2");
    handle.focus();
    await user.keyboard("{ArrowRight}");
    expect(handle).toHaveAttribute("aria-valuenow", "0.25");
    await user.click(screen.getByRole("button", { name: "Give me a hint" }));
    expect(line()).toHaveTextContent("First hint text.");
    await user.click(screen.getByRole("button", { name: "Give me a hint" }));
    await user.click(screen.getByRole("button", { name: "Give me a hint" }));
    expect(line()).toHaveTextContent("Third hint text.");
    expect(screen.getByRole("button", { name: "Hint 3 of 3" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Give me a hint" })).toBeNull();
    expect(screen.getAllByRole("button", { name: "I am still stuck" })).toHaveLength(1);
    handle.focus();
    await user.keyboard("{ArrowRight}");
    expect(line()).toHaveTextContent("Yes, that is big.");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(line()).toHaveTextContent("Closer means bigger.");
    await user.click(screen.getByRole("button", { name: "Finish" }));
    expect(screen.queryByRole("button", { name: "Finish" })).toBeNull();
  });

  it("renders each help control once during explore, and the handle only while dragging is allowed", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "x");
    await yes(user);
    expect(screen.queryByRole("slider")).toBeNull();
    await user.click(within(screen.getByTestId("jv-figure")).getByRole("button", { name: "Zone B" }));
    await waitFor(() => expect(line()).toHaveTextContent("Move the candle"));
    expect(screen.getAllByRole("button", { name: "Give me a hint" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "I am still stuck" })).toHaveLength(1);
    expect(screen.getByRole("slider", { name: "Candle position" })).toBeInTheDocument();
  });

  it("offers the stuck path and the words panel with the code checks", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "x");
    await yes(user);
    await user.click(screen.getByRole("button", { name: "I am still stuck" }));
    // at the first question it eases off and asks again, gently; the choices stay
    expect(screen.getByText(/One thing at a time/)).toBeInTheDocument();
    expect(screen.getByTestId("jv-figure")).toBeInTheDocument(); // the picture is still there
    expect(screen.queryByTestId("jv-words")).toBeNull(); // hidden until asked for
    await typeAndSend(user, "show me the steps");
    const panel = screen.getByTestId("jv-words");
    await user.click(within(panel).getByText("Show me in words"));
    expect(within(panel).getByText("Use the mirror formula")).toBeInTheDocument();
    expect(within(panel).getByText("1/v = 1/f - 1/u")).toBeInTheDocument();
    expect(within(panel).getByText("Checked by code")).toBeInTheDocument();
    expect(within(panel).getByText(/Putting 30 cm back .* \(passed\)/)).toBeInTheDocument();
    expect(within(panel).getByText(/Units were not all SI. \(did not pass\)/)).toBeInTheDocument();
    expect(within(panel).getByText(/Not every check passed/)).toBeInTheDocument();
  });

  it("asks for a missing number in the unit shown and then confirms", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "missing number");
    await waitFor(() => expect(line()).toHaveTextContent("How far is the candle, in cm?"));
    await user.type(screen.getByLabelText("Your answer"), "12 and 13{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent(/could not read that as a number/);
    await user.type(screen.getByLabelText("Your answer"), "30 cm{Enter}");
    await waitFor(() => expect(line()).toHaveTextContent("I read:"));
  });

  it("offers tap choices when the problem is ambiguous and re-reads with the choice", async () => {
    const user = userEvent.setup();
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    await typeAndSend(user, "ambiguous one");
    await user.click(await screen.findByRole("button", { name: "A lens" }));
    await waitFor(() => expect(line()).toHaveTextContent("I read:"));
    expect(deps.routed).toEqual(["ambiguous one", "ambiguous one|lens"]);
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("You chose: A lens");
  });

  it("answers greetings and distress with the fixed reply and no lesson, keeping the history", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "hi there");
    await waitFor(() => expect(line()).toHaveTextContent("Hello there."));
    await typeAndSend(user, "i will kill myself");
    await waitFor(() => expect(line()).toHaveTextContent("Please talk to someone you trust"));
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("Hello there.");
    expect(screen.queryByTestId("jv-figure")).toBeNull();
  });

  it("reads a typed attempt in the displayed unit", async () => {
    const user = userEvent.setup();
    const deps = fakeDeps({}, "attempt");
    render(<JarvisApp deps={deps} />);
    await typeAndSend(user, "x");
    await yes(user);
    expect(line()).toHaveTextContent("How far is the image?");
    await user.type(screen.getByLabelText("Your answer in cm"), "12 and 13{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent(/could not read/);
    expect(line()).toHaveTextContent("Not a number yet");
    await user.type(screen.getByLabelText("Your answer in cm"), "30 cm{Enter}");
    await waitFor(() => expect(line()).toHaveTextContent("Closer means bigger."));
    expect(deps.learnerFake.saved).toHaveLength(1);
  });

  it("accepts a number in words and a unit of the same kind in an answer", async () => {
    const user = userEvent.setup();
    const deps = fakeDeps({}, "attempt");
    render(<JarvisApp deps={deps} />);
    await typeAndSend(user, "x");
    await yes(user);
    await user.type(screen.getByLabelText("Your answer in cm"), "it is about thirty{Enter}");
    await waitFor(() => expect(line()).toHaveTextContent("Closer means bigger."));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("treats a question typed instead of an answer as a new message, not a failed number", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({}, "attempt")} />);
    await typeAndSend(user, "x");
    await yes(user);
    await user.type(screen.getByLabelText("Your answer in cm"), "second problem{Enter}");
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("second problem"));
  });

  it("starts a new lesson when a new problem is typed, and the old one stays in the history", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "first problem");
    await yes(user);
    expect(await screen.findByTestId("jv-figure")).toBeInTheDocument();
    await typeAndSend(user, "second problem");
    await waitFor(() => expect(screen.queryByTestId("jv-figure")).toBeNull());
    await yes(user);
    expect(await screen.findByTestId("jv-figure")).toBeInTheDocument();
    const log = screen.getByTestId("jv-thread");
    expect(within(log).getAllByTestId("jv-you")).toHaveLength(2);
    expect(log.textContent?.match(/I read: a candle/g)).toHaveLength(2);
  });

  it("keeps the lesson, its picture and its choices when a question Brownie cannot place is typed in the middle of it", async () => {
    const user = userEvent.setup();
    const base = fakeDeps();
    const deps = {
      ...base,
      route: (text: string, ctx: Parameters<typeof base.route>[1]) =>
        /capital of france/i.test(text) ? ({ kind: "unsure", reason: "no_family", say: { key: "t.hello" } } as const) : base.route(text, ctx),
    };
    render(<JarvisApp deps={deps} />);
    await typeAndSend(user, "first problem");
    await yes(user);
    expect(await screen.findByTestId("jv-figure")).toBeInTheDocument();
    await typeAndSend(user, "what is the capital of france");
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Your lesson is still here"));
    expect(screen.getByTestId("jv-figure")).toBeInTheDocument();
  });

  it("keeps the lesson when an idea question is typed in the middle of it and there is no live answer to offer", async () => {
    const user = userEvent.setup();
    const base = fakeDeps();
    const deps = {
      ...base,
      route: (text: string, ctx: Parameters<typeof base.route>[1]) =>
        /capital of france/i.test(text) ? ({ kind: "concept", reason: "concept", say: { key: "t.hello" } } as const) : base.route(text, ctx),
    };
    render(<JarvisApp deps={deps} />);
    await typeAndSend(user, "first problem");
    await yes(user);
    expect(await screen.findByTestId("jv-figure")).toBeInTheDocument();
    await typeAndSend(user, "what is the capital of france");
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Your lesson is still here"));
    expect(screen.getByTestId("jv-figure")).toBeInTheDocument();
  });

  it("lets the learner hide and show the picture", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "x");
    await yes(user);
    const hide = await screen.findByRole("button", { name: "Hide picture" });
    expect(hide).toHaveAttribute("aria-expanded", "true");
    await user.click(hide);
    expect(screen.getByRole("button", { name: "Show picture" })).toHaveAttribute("aria-expanded", "false");
  });

  it("hides and shows the picture when the learner says so, and Brownie says what it did", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "x");
    await yes(user);
    await typeAndSend(user, "hide the picture");
    expect(screen.getByRole("button", { name: "Show picture" })).toBeInTheDocument();
    expect(screen.getByText(/the picture is hidden/)).toBeInTheDocument();
    await typeAndSend(user, "show the picture");
    expect(screen.getByRole("button", { name: "Hide picture" })).toBeInTheDocument();
  });

  it("says so when there is no picture to hide", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "hide the picture");
    expect(screen.getByText(/no picture on the screen/)).toBeInTheDocument();
  });

  it("shows what was learned and forgets everything on request", async () => {
    const user = userEvent.setup();
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    await typeAndSend(user, "x");
    await yes(user);
    await user.click(within(screen.getByTestId("jv-figure")).getByRole("button", { name: "Zone B" }));
    expect(screen.queryByTestId("jv-learner")).toBeNull(); // hidden until asked for
    await typeAndSend(user, "what do you know about me");
    const panel = screen.getByTestId("jv-learner");
    await user.click(within(panel).getByText("What I have learned about you"));
    expect(within(panel).getByText("Skills")).toBeInTheDocument();
    expect(within(panel).getByText("Mistakes I have seen")).toBeInTheDocument();
    await user.click(within(panel).getByRole("button", { name: "Forget everything" }));
    expect(within(panel).getByText(/Done. I have forgotten everything/)).toBeInTheDocument();
    expect(within(panel).getByText(/Nothing yet/)).toBeInTheDocument();
    expect(deps.learnerFake.load().skills).toEqual({});
  });

  it("never stores or logs what was typed", async () => {
    const user = userEvent.setup();
    const spies = [vi.spyOn(console, "log"), vi.spyOn(console, "error"), vi.spyOn(console, "warn")];
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "my secret sentence 20 cm");
    await yes(user);
    expect(fetchSpy).not.toHaveBeenCalled();
    for (const sp of spies) expect(JSON.stringify(sp.mock.calls)).not.toContain("secret");
    expect(JSON.stringify({ ...window.localStorage })).not.toContain("secret");
    expect(window.location.href).not.toContain("secret");
  });
});

describe("header and menu", () => {
  it("has no always-visible Voice, Captions or New problem buttons, and one More menu with the right items", async () => {
    const user = userEvent.setup();
    stubSpeech();
    render(<JarvisApp deps={fakeDeps()} />);
    for (const name of ["Voice", "Captions", "New problem"]) expect(screen.queryByRole("button", { name })).toBeNull();
    const more = screen.getByRole("button", { name: "More" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    await user.click(more);
    const menu = screen.getByTestId("jv-menu");
    expect(more).toHaveAttribute("aria-expanded", "true");
    expect(within(menu).getByRole("button", { name: "New conversation" })).toBeInTheDocument();
    expect(within(menu).queryByRole("checkbox", { name: "Voice replies" })).toBeNull(); // voice is automatic; only "turn off the voice" changes it
    expect(within(menu).getByRole("checkbox", { name: "Use the guided tutor" })).toBeChecked();
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("jv-menu")).toBeNull();
    expect(more).toHaveFocus();
  });

  it("first render matches the server: voice items appear only after mount", async () => {
    const user = userEvent.setup();
    stubSpeech();
    const html = renderToString(<JarvisApp deps={fakeDeps()} />);
    expect(html).not.toContain("Voice replies");
    expect(html).not.toContain("Stop speaking");
    expect(html).not.toContain('data-testid="jv-mic"');
    stubMic();
    render(<JarvisApp deps={fakeDeps()} />);
    expect(await screen.findByTestId("jv-mic")).toBeInTheDocument();
  });

  it("New conversation clears the thread but keeps what was learned", async () => {
    const user = userEvent.setup();
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    await typeAndSend(user, "x");
    await yes(user);
    await user.click(within(screen.getByTestId("jv-figure")).getByRole("button", { name: "Zone B" }));
    expect(Object.keys(deps.learnerFake.load().skills).length).toBeGreaterThan(0);
    await openMenu(user);
    await user.click(screen.getByRole("button", { name: "New conversation" }));
    expect(line()).toHaveTextContent(/Hi, I am Brownie/);
    expect(screen.queryByTestId("jv-you")).toBeNull();
    expect(screen.queryByTestId("jv-figure")).toBeNull();
    expect(screen.queryByTestId("jv-echo")).toBeNull();
    expect(Object.keys(deps.learnerFake.load().skills).length).toBeGreaterThan(0);
  });

  it("switches the guided tutor off, remembers it, and offers to turn it back on", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<JarvisApp deps={fakeDeps()} />);
    await openMenu(user);
    const sw = screen.getByRole("checkbox", { name: "Use the guided tutor" });
    expect(sw).toBeChecked();
    await user.click(sw);
    expect(screen.getByTestId("jv-off")).toHaveTextContent("The guided tutor is off");
    expect(screen.getByRole("button", { name: "Turn the guided tutor back on" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Brownie chat/ })).toBeNull(); // there is one route: no second chat to send people to
    expect(screen.queryByLabelText(/type your problem/i)).toBeNull();
    unmount();
    render(<JarvisApp deps={fakeDeps()} />);
    await waitFor(() => expect(screen.getByTestId("jv-off")).toBeInTheDocument());
    await openMenu(user);
    await user.click(screen.getByRole("checkbox", { name: "Use the guided tutor" }));
    expect(await screen.findByLabelText(/type your problem/i)).toBeInTheDocument();
  });
});

describe("the warm start", () => {
  it("opens with a short hello and the subjects to pick, not a wall of text", async () => {
    render(<JarvisApp deps={fakeDeps()} />);
    const hello = line().textContent ?? "";
    expect(hello.length).toBeLessThan(90);
    const quick = screen.getByTestId("jv-quick");
    for (const name of ["Maths", "Physics", "Chemistry", "Biology", "Something else"]) expect(within(quick).getByRole("button", { name })).toBeInTheDocument();
    expect(screen.getByLabelText(/type your problem/i)).toBeInTheDocument(); // typing a problem is always allowed
  });

  it("walks subject, topic, then the class flow, and starts the first lesson of the plan", async () => {
    const user = userEvent.setup();
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    await user.click(screen.getByRole("button", { name: "Physics" }));
    await waitFor(() => expect(line()).toHaveTextContent(/Which topic/));
    await user.click(screen.getByRole("button", { name: "Light" }));
    await waitFor(() => expect(line()).toHaveTextContent(/problem you get stuck on, or shall we follow your class flow/));
    await user.click(screen.getByRole("button", { name: "Follow my class flow" }));
    await waitFor(() => expect(line()).toHaveTextContent("Which class are you in?"));
    await user.click(screen.getByRole("button", { name: "Class 10" }));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Here is the plan for Light: Mirrors, Lenses."));
    await waitFor(() => expect(screen.getByTestId("jv-figure")).toBeInTheDocument()); // the first step of the plan is running
    expect(deps.routed[0]).toMatch(/concave mirror/); // the plan step is read by the same code as anything typed
  });

  it("offers the topics of a subject that has explainers, and still lets the learner type a problem", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await user.click(screen.getByRole("button", { name: "Chemistry" }));
    await waitFor(() => expect(line()).toHaveTextContent(/Chemistry, good. Which topic/));
    expect(screen.getByRole("button", { name: "Acids and bases" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "I have a problem" })).toBeInTheDocument();
    expect(screen.getByLabelText(/type your problem/i)).toBeInTheDocument();
  });

  it("takes a typed subject or topic, and a problem can be typed at any point", async () => {
    const user = userEvent.setup();
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    await typeAndSend(user, "maths");
    await waitFor(() => expect(line()).toHaveTextContent(/Maths, good/));
    await typeAndSend(user, "I want to learn about equations");
    await waitFor(() => expect(line()).toHaveTextContent(/Equations\./));
    await typeAndSend(user, "a candle 20 cm from a mirror"); // a problem, typed mid-flow, is just solved
    await waitFor(() => expect(line()).toHaveTextContent("I read: a candle 20 cm from a mirror."));
  });

  it("makes practice ready in the background while the learner answers", async () => {
    const user = userEvent.setup();
    const practice = vi.fn((p: import("@/lib/jarvis/types").ParsedProblem, n: number) => ({ ...p, notes: [`v${n}`] }));
    render(<JarvisApp deps={fakeDeps({ practice })} />);
    await user.click(screen.getByRole("button", { name: "Physics" }));
    await user.click(await screen.findByRole("button", { name: "Light" }));
    await waitFor(() => expect(screen.getByTestId("jv-prep")).toHaveTextContent("Your practice set is ready: 4 problems."), { timeout: 4000 });
    expect(practice).toHaveBeenCalledTimes(4);
  });
});

describe("example cards and lesson tracker", () => {
  it("shows example problems on the blank screen, sends one on tap, and then hides them", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    expect(screen.queryByTestId("jv-starters")).toBeNull(); // not on the warm start
    await user.click(screen.getByRole("button", { name: "Physics" }));
    await user.click(await screen.findByRole("button", { name: "I have a problem" }));
    const cards = screen.getByTestId("jv-starters");
    expect(within(cards).getAllByRole("button")).toHaveLength(5);
    await user.click(within(cards).getByRole("button", { name: /Solve for x/ }));
    expect(await screen.findByTestId("jv-you")).toHaveTextContent("Solve 2x + 5 = 17");
    expect(screen.queryByTestId("jv-starters")).toBeNull();
  });

  it("shows the stages of a lesson and marks the current one", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    expect(screen.queryByTestId("jv-track")).toBeNull();
    await typeAndSend(user, "x");
    await yes(user);
    const track = await screen.findByTestId("jv-track");
    expect(within(track).getByText("Guess").closest("li")).toHaveAttribute("aria-current", "step");
    expect(within(track).getByText("Wrap up")).toBeInTheDocument();
  });
});

describe("speaking pace and the stage by command", () => {
  it("understands slow down and normal speed, and keeps the choice on the device", async () => {
    const user = userEvent.setup();
    window.localStorage.removeItem("yt_jarvis_slow");
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "slow down");
    await waitFor(() => expect(line()).toHaveTextContent("Okay, I will speak more slowly."));
    expect(window.localStorage.getItem("yt_jarvis_slow")).toBe("1");
    await typeAndSend(user, "normal speed");
    await waitFor(() => expect(line()).toHaveTextContent("Okay, back to my normal speed."));
    expect(window.localStorage.getItem("yt_jarvis_slow")).toBe("0");
  });

  it("opens the board on its own with no lesson (a blank whiteboard), and the board or the video during a lesson", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "show the whiteboard");
    await waitFor(() => expect(line()).toHaveTextContent("Here is the whiteboard.")); // no lesson needed: the panel opens, blank, to draw on
    expect(screen.getByTestId("jv-whiteboard")).toBeInTheDocument();
    await typeAndSend(user, "x");
    await yes(user);
    await typeAndSend(user, "show the whiteboard");
    await waitFor(() => expect(line()).toHaveTextContent("Here is the whiteboard."));
    expect(screen.getByTestId("jv-whiteboard")).toBeInTheDocument();
    await typeAndSend(user, "play the video");
    await waitFor(() => expect(line()).toHaveTextContent("Here is the video area."));
    expect(screen.getByTestId("jv-video")).toBeInTheDocument();
    await typeAndSend(user, "show the picture");
    await waitFor(() => expect(line()).toHaveTextContent(/picture/i));
    expect(screen.queryByTestId("jv-video")).toBeNull();
  });
});

describe("the break nudge", () => {
  it("says one kind line after a long stretch, and not again straight away", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    try {
      render(<JarvisApp deps={fakeDeps()} />);
      expect(screen.getByTestId("jv-thread").textContent).not.toMatch(/sip of water/);
      act(() => {
        vi.advanceTimersByTime(41 * 60 * 1000);
      });
      expect(screen.getByTestId("jv-thread")).toHaveTextContent(/A short stretch and a sip of water can help/);
      act(() => {
        vi.advanceTimersByTime(10 * 60 * 1000);
      });
      expect(screen.getByTestId("jv-thread").textContent?.match(/sip of water/g)).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the stage's board", () => {
  it("can be switched to beside the picture, and gives nothing away while the learner is still guessing", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "x");
    await yes(user);
    await user.click(await screen.findByRole("button", { name: "Board" }));
    expect(screen.getByTestId("jv-whiteboard")).toBeInTheDocument();
    expect(screen.queryByTestId("jv-wb-notes")).toBeNull(); // the guess comes first: no steps, no answer
    await user.click(screen.getByRole("button", { name: "Picture" }));
    expect(screen.queryByTestId("jv-whiteboard")).toBeNull();
  });
});

describe("practice and ask-about-the-picture", () => {
  it("offers practice after a lesson, starts a new one with the new numbers, and can move on", async () => {
    const user = userEvent.setup();
    const practice = vi.fn((p: import("@/lib/jarvis/types").ParsedProblem) => ({ ...p, notes: ["practice"] }));
    const deps = fakeDeps({ practice }, "attempt");
    render(<JarvisApp deps={deps} />);
    await typeAndSend(user, "x");
    await yes(user);
    await user.type(screen.getByLabelText("Your answer in cm"), "30 cm{Enter}");
    await waitFor(() => expect(line()).toHaveTextContent("Closer means bigger."));
    await user.click(await screen.findByRole("button", { name: /finish|done/i }));
    await user.click(await screen.findByRole("button", { name: "Try another like this" }));
    expect(practice).toHaveBeenCalledWith(expect.anything(), 0);
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("practice number 1");
    expect(await screen.findByLabelText("Your answer in cm")).toBeInTheDocument();
  });

  it("turns tap-to-ask on from the picture bar and by saying so", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "x");
    await yes(user);
    const toggle = screen.getByRole("button", { name: "Ask about the picture" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await user.click(toggle);
    expect(screen.getByRole("button", { name: "Done asking" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Done asking" }));
    await typeAndSend(user, "ask about the picture");
    expect(screen.getByRole("button", { name: "Done asking" })).toBeInTheDocument();
    expect(screen.getByText(/Tap any part of the picture/)).toBeInTheDocument();
  });
});

describe("voice replies", () => {
  it("is on by itself: speaks each new line and offers Stop speaking, with no switch to turn it on", async () => {
    const user = userEvent.setup();
    const spoken = stubSpeech();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "hi there");
    await waitFor(() => expect(line()).toHaveTextContent("Hello there."));
    await waitFor(() => expect(spoken.map((u) => u.text)).toEqual(["Hello there."]));
    await screen.findByRole("button", { name: "Stop speaking" });
    await typeAndSend(user, "hi again"); // typing stops the first line; the new reply speaks and brings its own control
    await waitFor(() => expect(spoken).toHaveLength(2));
    await user.click(await screen.findByRole("button", { name: "Stop speaking" }));
    expect(screen.queryByRole("button", { name: "Stop speaking" })).toBeNull();
    // a line that ends on its own also clears the control
    await typeAndSend(user, "hi once more");
    await waitFor(() => expect(spoken).toHaveLength(3));
    expect(await screen.findByRole("button", { name: "Stop speaking" })).toBeInTheDocument();
    act(() => spoken[2].onend?.());
    expect(screen.queryByRole("button", { name: "Stop speaking" })).toBeNull();
  });

  it("stops the voice at once when the learner starts typing", async () => {
    const user = userEvent.setup();
    const spoken = stubSpeech();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "hi there");
    await waitFor(() => expect(spoken.length).toBeGreaterThan(0));
    await screen.findByRole("button", { name: "Stop speaking" });
    const cancel = (globalThis as unknown as { speechSynthesis: { cancel: ReturnType<typeof vi.fn> } }).speechSynthesis.cancel;
    cancel.mockClear();
    await user.type(screen.getByRole("textbox"), "x");
    expect(cancel).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Stop speaking" })).toBeNull();
  });

  it("goes quiet only when the learner says so, for this visit only, and comes back when asked", async () => {
    const user = userEvent.setup();
    const spoken = stubSpeech();
    const { unmount } = render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "turn off the voice");
    expect(screen.getByText("Voice is off.")).toBeInTheDocument();
    await typeAndSend(user, "hi there");
    await waitFor(() => expect(line()).toHaveTextContent("Hello there."));
    expect(spoken.map((u) => u.text)).not.toContain("Hello there.");
    unmount();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "hi again");
    await waitFor(() => expect(line()).toHaveTextContent("Hello there."));
    await waitFor(() => expect(spoken.map((u) => u.text)).toContain("Hello there.")); // a command never silences her for good
    await typeAndSend(user, "turn off the voice");
    await typeAndSend(user, "turn the voice on");
    expect(screen.getByText(/Voice is on/)).toBeInTheDocument();
  });

  it("shows no speaker, no microphone and no voice menu item when the voice switch is off", async () => {
    const user = userEvent.setup();
    vi.stubEnv("NEXT_PUBLIC_JARVIS_VOICE", "false");
    stubSpeech();
    stubMic();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "hi there");
    await waitFor(() => expect(line()).toHaveTextContent("Hello there."));
    expect(screen.queryByRole("button", { name: "Stop speaking" })).toBeNull();
    expect(screen.queryByRole("button", { name: /talk to brownie|stop listening/i })).toBeNull();
    expect(screen.queryByTestId("jv-mic")).toBeNull();
    expect(screen.queryByText(/voice|captions|microphone/i)).toBeNull();
  });
});

describe("microphone", () => {
  it("is hidden without browser support and when listening is switched off", () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_LISTEN", "true");
    const first = render(<JarvisApp deps={fakeDeps()} />); // no SpeechRecognition in this browser
    expect(screen.queryByTestId("jv-mic")).toBeNull();
    first.unmount();
    vi.stubGlobal("webkitSpeechRecognition", FakeRec);
    vi.stubEnv("NEXT_PUBLIC_JARVIS_LISTEN", "false");
    render(<JarvisApp deps={fakeDeps()} />);
    expect(screen.queryByTestId("jv-mic")).toBeNull();
  });

  it("shows a notice on first use, and after Continue listens and sends the final words after a short beat", async () => {
    stubMic();
    const user = userEvent.setup();
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    const notice = screen.getByTestId("jv-mic-notice");
    expect(notice).toHaveTextContent("Your browser may send what you say to its maker to turn it into text. Brownie reads the text on this device like anything you type.");
    expect(FakeRec.all).toHaveLength(0); // nothing listens before Continue
    await user.click(within(notice).getByRole("button", { name: "Continue" }));
    expect(window.localStorage.getItem("yt_jarvis_mic_ok")).toBe("1");
    expect(screen.queryByTestId("jv-mic-notice")).toBeNull();
    expect(FakeRec.all).toHaveLength(1);
    expect(latestRec().started).toBe(true);
    expect(screen.getByTestId("jv-listening")).toHaveTextContent("Listening...");
    expect(screen.getByRole("button", { name: "Stop listening" })).toBeInTheDocument();

    act(() => latestRec().onresult?.(heard("a candle", false)));
    expect(screen.getByLabelText(/type your problem/i)).toHaveValue("a candle"); // live words
    act(() => latestRec().onresult?.(heard("a candle at 20 cm")));
    act(() => latestRec().onend?.());
    expect(screen.getByLabelText(/type your problem/i)).toHaveValue("a candle at 20 cm");
    expect(deps.routed).toEqual([]); // a visible beat first
    await waitFor(() => expect(deps.routed).toEqual(["a candle at 20 cm"]));
    expect(screen.getByLabelText(/type your problem/i)).toHaveValue("");
    await waitFor(() => expect(line()).toHaveTextContent("I read:"));
  });

  it("remembers Continue and does not ask again", async () => {
    stubMic();
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    expect(screen.queryByTestId("jv-mic-notice")).toBeNull();
    expect(FakeRec.all).toHaveLength(1);
  });

  it("Not now keeps the microphone closed and the learner can still type", async () => {
    stubMic();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    await user.click(screen.getByRole("button", { name: "Not now" }));
    expect(window.localStorage.getItem("yt_jarvis_mic_ok")).toBe("0");
    expect(FakeRec.all).toHaveLength(0);
    expect(screen.queryByTestId("jv-mic-notice")).toBeNull();
    expect(screen.getByLabelText(/type your problem/i)).toBeInTheDocument();
  });

  it("does not auto-send when the learner types during the beat", async () => {
    stubMic();
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup({ delay: null }); // typing takes no time, so a slow machine cannot outrun the 600 ms send timer
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    act(() => latestRec().onresult?.(heard("a candle")));
    await user.type(screen.getByLabelText(/type your problem/i), " please");
    await new Promise((r) => setTimeout(r, 900));
    expect(deps.routed).toEqual([]);
    expect(screen.getByLabelText(/type your problem/i)).toHaveValue("a candle please");
  });

  it("tapping again stops listening", async () => {
    stubMic();
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    await user.click(screen.getByRole("button", { name: "Stop listening" }));
    expect(screen.queryByTestId("jv-listening")).toBeNull();
    expect(screen.getByRole("button", { name: "Talk to Brownie" })).toBeInTheDocument();
  });

  it.each([
    ["not-allowed", /cannot use the microphone/],
    ["network", /listening service did not answer/],
    ["audio-capture", /could not hear that/],
  ])("says what went wrong in plain words for %s", async (code, expected) => {
    stubMic();
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    act(() => {
      latestRec().onerror?.({ error: code });
      latestRec().onend?.();
    });
    expect(line()).toHaveTextContent(expected);
    expect(screen.queryByTestId("jv-listening")).toBeNull();
  });

  it("takes the mic away after the listening service cannot be reached, instead of failing the same way again", async () => {
    stubMic();
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    act(() => {
      latestRec().onerror?.({ error: "network" });
      latestRec().onend?.();
    });
    expect(line()).toHaveTextContent(/voice typing is off here for now/);
    expect(screen.queryByRole("button", { name: "Talk to Brownie" })).toBeNull();
    expect(screen.getByLabelText(/type your problem/i)).toBeInTheDocument(); // typing still works
  });

  it("explains a blocked microphone once, then switches the mic off if it is refused again", async () => {
    stubMic();
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    act(() => {
      latestRec().onerror?.({ error: "not-allowed" });
      latestRec().onend?.();
    });
    expect(line()).toHaveTextContent(/lock icon/);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    act(() => {
      latestRec().onerror?.({ error: "not-allowed" });
      latestRec().onend?.();
    });
    expect(line()).toHaveTextContent(/switched voice typing off here/);
    expect(screen.queryByRole("button", { name: "Talk to Brownie" })).toBeNull();
  });

  it("does not offer the mic in an embedded browser that has no speech service", async () => {
    stubMic();
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 Chrome/130 Electron/33.0.0 Safari/537.36");
    render(<JarvisApp deps={fakeDeps()} />);
    await screen.findByLabelText(/type your problem/i);
    expect(screen.queryByTestId("jv-mic")).toBeNull();
    expect(screen.queryByRole("button", { name: "Talk to Brownie" })).toBeNull();
    vi.restoreAllMocks();
  });

  it("stays on: it reopens after Brownie finishes speaking, and keeps listening through silences, saying nothing", async () => {
    stubMic();
    const spoken = stubSpeech();
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup();
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    expect(FakeRec.all).toHaveLength(1);
    act(() => latestRec().onresult?.(heard("hi there")));
    act(() => latestRec().onend?.());
    await waitFor(() => expect(line()).toHaveTextContent("Hello there."));
    await waitFor(() => expect(spoken.map((u) => u.text)).toContain("Hello there."));
    // the mic stays on while she talks, so the learner can cut in
    await waitFor(() => expect(latestRec().started).toBe(true));
    expect(screen.queryByTestId("jv-mic-paused")).toBeNull();
    expect(screen.getByTestId("jv-listening")).toBeInTheDocument();
    const cancels = (window.speechSynthesis.cancel as ReturnType<typeof vi.fn>).mock.calls.length;
    act(() => latestRec().onresult?.(heard("hello there"))); // her own voice coming back through the speakers: ignored
    expect((window.speechSynthesis.cancel as ReturnType<typeof vi.fn>).mock.calls.length).toBe(cancels);
    act(() => latestRec().onresult?.(heard("wait, what about the valve")));
    await waitFor(() => expect((window.speechSynthesis.cancel as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(cancels));
    act(() => latestRec().onend?.());
    await waitFor(() => expect(latestRec().started).toBe(true));

    // silence, again and again: it just listens again, and never says it has given up
    for (let n = 1; n <= 4; n++) {
      const count = FakeRec.all.length;
      await new Promise((r) => setTimeout(r, 700)); // a round that lasted a while, as a real silence does
      act(() => latestRec().onend?.());
      await waitFor(() => expect(FakeRec.all).toHaveLength(count + 1));
    }
    expect(line()).not.toHaveTextContent(/stop listening|quiet/);
  }, 30000);

  it("only the learner turns it off: the mic button, or saying 'stop listening'", async () => {
    stubMic();
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup();
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    expect(FakeRec.all).toHaveLength(1);
    // by voice
    act(() => latestRec().onresult?.(heard("stop listening")));
    await waitFor(() => expect(line()).toHaveTextContent(/stopped listening/), { timeout: 4000 });
    await new Promise((r) => setTimeout(r, 600));
    expect(screen.queryByTestId("jv-listening")).toBeNull();
    expect(FakeRec.all.length).toBe(1); // it did not come back on by itself
    // by the button, after turning it on again
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    const before = FakeRec.all.length;
    await user.click(screen.getByRole("button", { name: "Stop listening" }));
    await new Promise((r) => setTimeout(r, 700));
    expect(FakeRec.all.length).toBe(before);
    expect(screen.queryByTestId("jv-listening")).toBeNull();
  }, 20000);

  it("phrases add up and only a pause sends them, so a sentence is never cut in half", async () => {
    stubMic();
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup();
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    act(() => latestRec().onresult?.(heard("a candle at 20")));
    await new Promise((r) => setTimeout(r, 700)); // a thinking pause, shorter than the beat
    expect(deps.routed).toEqual([]);
    act(() => latestRec().onresult?.(heard("cm from a mirror")));
    expect(screen.getByLabelText(/type your problem/i)).toHaveValue("a candle at 20 cm from a mirror");
    await waitFor(() => expect(deps.routed).toEqual(["a candle at 20 cm from a mirror"]), { timeout: 5000 });
  }, 20000);

  it("a round that ends does not drop a message that is waiting for its pause", async () => {
    stubMic();
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup();
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    act(() => latestRec().onresult?.(heard("a candle at 20 cm")));
    act(() => latestRec().onend?.()); // the browser closes the round and the mic reopens
    await waitFor(() => expect(FakeRec.all.length).toBeGreaterThan(1));
    await waitFor(() => expect(deps.routed).toEqual(["a candle at 20 cm"]), { timeout: 5000 });
  }, 20000);

  it("gives up with a plain message only when starting keeps failing straight away", async () => {
    stubMic();
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    for (let n = 2; n <= 5; n++) {
      act(() => latestRec().onend?.()); // closes at once, with nothing heard
      await waitFor(() => expect(FakeRec.all).toHaveLength(n), { timeout: 5000 });
    }
    act(() => latestRec().onend?.());
    await waitFor(() => expect(line()).toHaveTextContent(/could not hear that/), { timeout: 5000 });
  }, 30000);

  it("switches itself off after a very long silence, and says so", async () => {
    stubMic();
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    vi.setSystemTime(Date.now() + 16 * 60 * 1000);
    act(() => latestRec().onend?.());
    vi.useRealTimers();
    await waitFor(() => expect(line()).toHaveTextContent(/quiet for a long time/));
  }, 20000);

  it("a tap on the mic stops Brownie's speech at once", async () => {
    stubMic();
    const spoken = stubSpeech();
    const cancel = (globalThis as unknown as { speechSynthesis: { cancel: ReturnType<typeof vi.fn> } }).speechSynthesis.cancel;
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    expect(spoken).toHaveLength(0); // nothing said yet
    cancel.mockClear();
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    expect(cancel).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Stop speaking" })).toBeNull();
  });
});

describe("idea questions", () => {
  const concept = { kind: "concept" as const, reason: "no_family", say: s("t.hello") };
  const label = "Brownie's AI wrote this in words. Your device did not check it, so check anything important with your teacher or your book.";

  it("offers an explicit Ask Brownie button with the notice, and never sends on its own", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
    const { fakeAsk } = await import("@/lib/jarvis/askFake");
    const ask = fakeAsk();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, ask })} />);
    await typeAndSend(user, "what is organic chemistry");
    const button = await screen.findByRole("button", { name: "Ask Brownie" });
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("This sends your question to Brownie's AI on our server. Numbers and drawings on this screen still come from code.");
    expect(ask.calls).toEqual([]);
    await user.click(button);
    expect(await screen.findByText("A fake answer in words.")).toBeInTheDocument();
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(ask.calls).toEqual(["what is organic chemistry"]);
    expect(screen.queryByRole("button", { name: "Ask Brownie" })).toBeNull();
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("You chose: Ask Brownie");
    // follow-ups
    await user.click(screen.getByRole("button", { name: "Show me with numbers" }));
    expect(line()).toHaveTextContent(/Type a problem with numbers/);
    expect(ask.calls).toHaveLength(1);
  });

  it("offers Ask another after an answer", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
    const { fakeAsk } = await import("@/lib/jarvis/askFake");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, ask: fakeAsk() })} />);
    await typeAndSend(user, "why is the sky blue");
    await user.click(await screen.findByRole("button", { name: "Ask Brownie" }));
    await user.click(await screen.findByRole("button", { name: "Ask another" }));
    expect(line()).toHaveTextContent(/next question/);
    expect(screen.queryByRole("button", { name: "Ask another" })).toBeNull();
  });

  it("shows a thinking indicator while waiting for the answer", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
    let finish: (v: { ok: true; text: string; label: string }) => void = () => undefined;
    const ask = () => new Promise<{ ok: true; text: string; label: string }>((r) => (finish = r));
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, ask })} />);
    await typeAndSend(user, "what is a noun");
    await user.click(await screen.findByRole("button", { name: "Ask Brownie" }));
    expect(screen.getByTestId("jv-thinking")).toHaveTextContent("Brownie is thinking...");
    await act(async () => finish({ ok: true, text: "A noun names something.", label }));
    expect(screen.queryByTestId("jv-thinking")).toBeNull();
    expect(screen.getByText("A noun names something.")).toBeInTheDocument();
  });

  it("turns the guided tutor back on from the off screen", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await openMenu(user);
    await user.click(screen.getByRole("checkbox", { name: "Use the guided tutor" }));
    await user.click(screen.getByRole("button", { name: "Turn the guided tutor back on" }));
    expect(screen.queryByTestId("jv-off")).toBeNull();
    expect(screen.getByLabelText(/type your problem/i)).toBeInTheDocument();
  });

  it("shows no button, only an honest line, when the model switch is off", async () => {
    const { fakeAsk } = await import("@/lib/jarvis/askFake");
    const ask = fakeAsk();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, ask })} />);
    await typeAndSend(user, "what is organic chemistry");
    await waitFor(() => expect(line()).toHaveTextContent(/cannot answer those here yet/));
    expect(screen.queryByRole("button", { name: "Ask Brownie" })).toBeNull();
    expect(screen.queryByRole("link", { name: /Brownie chat/ })).toBeNull();
    expect(ask.calls).toEqual([]);
  });

  it("shows no button when no ask function is wired, even with the model switch on", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept })} />);
    await typeAndSend(user, "what is organic chemistry");
    await waitFor(() => expect(line()).toHaveTextContent(/cannot answer those here yet/));
    expect(screen.queryByRole("button", { name: "Ask Brownie" })).toBeNull();
  });

  it.each([
    ["disabled", /switched off here/],
    ["consent", /guardian's consent/],
    ["limit", /try again a little later/],
  ] as const)("maps the %s reason to a friendly Brownie message", async (reason, expected) => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
    const { fakeAsk } = await import("@/lib/jarvis/askFake");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, ask: fakeAsk({ ok: false, reason }) })} />);
    await typeAndSend(user, "what is organic chemistry");
    await user.click(await screen.findByRole("button", { name: "Ask Brownie" }));
    await waitFor(() => expect(line()).toHaveTextContent(expected));
    expect(screen.queryByRole("link", { name: /Brownie chat/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Ask Brownie" })).toBeNull();
  });

  it("maps the error reason to try again, and the retry asks again", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
    const { fakeAsk } = await import("@/lib/jarvis/askFake");
    const ask = fakeAsk({ ok: false, reason: "error" });
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, ask })} />);
    await typeAndSend(user, "what is organic chemistry");
    await user.click(await screen.findByRole("button", { name: "Ask Brownie" }));
    await waitFor(() => expect(line()).toHaveTextContent(/could not answer that just now/));
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(ask.calls).toHaveLength(2));
  });

  it("treats a thrown ask as the error reason", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, ask: () => Promise.reject(new Error("boom")) })} />);
    await typeAndSend(user, "what is organic chemistry");
    await user.click(await screen.findByRole("button", { name: "Ask Brownie" }));
    await waitFor(() => expect(line()).toHaveTextContent(/could not answer that just now/));
  });
});

describe("the voice and the mic cannot be switched off by accident", () => {
  it("a spoken or typed 'be quiet' silences Brownie for this visit only, says so on screen, and one tap brings her back", async () => {
    stubSpeech();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "be quiet");
    await waitFor(() => expect(screen.getByTestId("jv-voice-off")).toBeInTheDocument());
    expect(window.localStorage.getItem("yt_jarvis_voice_pref")).toBeNull(); // not saved: the next visit starts with her voice on
    await user.click(within(screen.getByTestId("jv-voice-off")).getByRole("button", { name: "Turn the voice on" }));
    await waitFor(() => expect(screen.queryByTestId("jv-voice-off")).toBeNull());
  });

  it("forgets a 'voice off' saved by the old code, so nobody stays silenced by a mis-heard word", async () => {
    const spoken = stubSpeech();
    window.localStorage.setItem("yt_jarvis_voice", "0"); // the old key, as it was left in the owner's browser
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "hi there");
    await waitFor(() => expect(spoken.map((u) => u.text)).toContain("Hello there."));
    expect(screen.queryByTestId("jv-voice-off")).toBeNull();
  });

  it("a bare 'mute' or 'quiet' (easy to mis-hear) is not a voice-off command any more", async () => {
    stubSpeech();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "quiet");
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByTestId("jv-voice-off")).toBeNull();
  });

  it("the mic listens for English or Hindi, and the choice moves the live listener to the other language", async () => {
    stubMic();
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    expect(screen.getByTestId("jv-miclang")).toHaveAccessibleName(/English/);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    expect(latestRec().lang).toBe("en-IN");
    await user.click(screen.getByTestId("jv-miclang"));
    expect(screen.getByTestId("jv-miclang")).toHaveAccessibleName(/Hindi/);
    await waitFor(() => expect(latestRec().lang).toBe("hi-IN"), { timeout: 3000 });
    expect(window.localStorage.getItem("yt_jarvis_mic_lang")).toBe("1"); // remembered
  });

  it("drops what the mic hears when it is Brownie's own voice coming back, and keeps what the learner says", async () => {
    stubMic();
    const spoken = stubSpeech();
    vi.stubEnv("NEXT_PUBLIC_JARVIS_CONVERSE", "true");
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    window.localStorage.setItem("yt_jarvis_converse", "1");
    const user = userEvent.setup();
    const concept = { kind: "concept" as const, reason: "no_family", say: { key: "t.hello" } };
    const converse = vi.fn(async () => ({ ok: true as const, intent: "explain", say: ["A rocket pushes hot gas out of its back very fast."], actions: [], label: "AI" }));
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse })} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    act(() => latestRec().onresult?.(heard("tell me about my favourite football club please")));
    await waitFor(() => expect(spoken.map((u) => u.text)).toContain("A rocket pushes hot gas out of its back very fast."), { timeout: 10000 });
    for (const u of [...spoken]) act(() => u.onend?.());
    await waitFor(() => expect(FakeRec.all.length).toBeGreaterThan(1), { timeout: 6000 });
    // her words come back through the speaker
    act(() => latestRec().onresult?.(heard("a rocket pushes hot gas out of its back")));
    expect(screen.getByLabelText(/type your problem/i)).toHaveValue("");
    // the learner speaks
    act(() => latestRec().onresult?.(heard("why does it go up and not sideways")));
    expect(screen.getByLabelText(/type your problem/i)).toHaveValue("why does it go up and not sideways");
  }, 40000);

  it("keeps the mic open while she speaks, and her own words do not interrupt her", async () => {
    stubMic();
    const spoken = stubSpeech();
    window.localStorage.setItem("yt_jarvis_mic_ok", "1");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await user.click(screen.getByRole("button", { name: "Talk to Brownie" }));
    act(() => latestRec().onresult?.(heard("hi there")));
    await waitFor(() => expect(spoken.map((u) => u.text)).toContain("Hello there."), { timeout: 5000 });
    await waitFor(() => expect(latestRec().started).toBe(true), { timeout: 9000 });
    await waitFor(() => expect(screen.queryByTestId("jv-mic-paused")).toBeNull(), { timeout: 9000 });
  }, 25000);
});

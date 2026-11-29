import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import { fakeDeps } from "./fixtures";

vi.mock("@/lib/jarvis/copy", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/lib/jarvis/copy")>();
  const { TEST_COPY } = await import("./fixtures");
  return { ...o, copy: (say: import("@/lib/jarvis/types").Say) => o.copy(say, { ...o.copyTables(), ...TEST_COPY }) };
});
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

configure({ asyncUtilTimeout: 4000 });

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function typeAndSend(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.type(await screen.findByLabelText(/type your problem|your answer/i), `${text}{Enter}`);
}
const line = () => screen.getByTestId("jv-line");

describe("JarvisApp", () => {
  it("starts blank, reads the problem back, and plays the lesson", async () => {
    const user = userEvent.setup();
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    expect(line()).toHaveTextContent(/Hi, I am Brownie/);
    expect(screen.getByLabelText(/type your problem/i)).toHaveFocus();
    await typeAndSend(user, "a candle 20 cm from a mirror");
    await waitFor(() => expect(line()).toHaveTextContent("I read: a candle 20 cm from a mirror."));
    expect(screen.getByTestId("jv-you")).toHaveTextContent("a candle 20 cm from a mirror");
    await user.click(screen.getByText("How I read it"));
    expect(screen.getByText("Read 20 cm as the candle distance.")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Yes, that is right" }));
    expect(line()).toHaveTextContent("Where will it form?");
    // zones act as the choices and work from the keyboard
    const zone = within(screen.getByTestId("jv-figure")).getByRole("button", { name: "Zone A" });
    zone.focus();
    await user.keyboard("{Enter}");
    expect(line()).toHaveTextContent("Here is why");
    expect(screen.getByText("Parallel rays meet at F")).toBeInTheDocument();
    expect(within(screen.getByLabelText("Numbers")).getByText("30 cm")).toBeInTheDocument(); // readouts after the cue
    await waitFor(() => expect(line()).toHaveTextContent("Move the candle"));
    expect(deps.learnerFake.saved.length).toBeGreaterThan(0);
  });

  it("drags the candle with the keyboard, shows hints, the band, and the win", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "x");
    await user.click(await screen.findByRole("button", { name: "Yes, that is right" }));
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
    await user.click(await screen.findByRole("button", { name: "Yes, that is right" }));
    expect(screen.queryByRole("slider")).toBeNull();
    await user.click(within(screen.getByTestId("jv-figure")).getByRole("button", { name: "Zone B" }));
    await waitFor(() => expect(line()).toHaveTextContent("Move the candle"));
    expect(screen.getAllByRole("button", { name: "Give me a hint" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "I am still stuck" })).toHaveLength(1);
    expect(screen.getByRole("slider", { name: "Candle position" })).toBeInTheDocument();
  });

  it("first render matches the server: Voice and saved switches appear only after mount", () => {
    vi.stubGlobal("speechSynthesis", { speak: vi.fn(), cancel: vi.fn() });
    window.localStorage.setItem("yt_jarvis_captions", "0");
    const html = renderToString(<JarvisApp deps={fakeDeps()} />);
    expect(html).not.toContain("Voice");
    expect(html).toContain('aria-pressed="true"');
    render(<JarvisApp deps={fakeDeps()} />);
    expect(screen.getByRole("button", { name: "Voice" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Captions" })).toHaveAttribute("aria-pressed", "false");
  });

  it("offers the stuck path and the words panel with the code checks", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "x");
    await user.click(await screen.findByRole("button", { name: "Yes, that is right" }));
    await user.click(screen.getByRole("button", { name: "I am still stuck" }));
    expect(screen.getByText(/short video for this is not ready/)).toBeInTheDocument();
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
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    await typeAndSend(user, "missing number");
    await waitFor(() => expect(line()).toHaveTextContent("How far is the candle, in cm?"));
    await user.type(screen.getByLabelText("Your answer"), "words{Enter}");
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
  });

  it("answers greetings and distress with the fixed reply and no lesson", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "hi there");
    await waitFor(() => expect(line()).toHaveTextContent("Hello there."));
    await user.click(screen.getByRole("button", { name: "New problem" }));
    await typeAndSend(user, "i will kill myself");
    await waitFor(() => expect(line()).toHaveTextContent("Please talk to someone you trust"));
    expect(screen.queryByTestId("jv-figure")).toBeNull();
  });

  it("reads a typed attempt in the displayed unit", async () => {
    const user = userEvent.setup();
    const deps = fakeDeps({}, "attempt");
    render(<JarvisApp deps={deps} />);
    await typeAndSend(user, "x");
    await user.click(await screen.findByRole("button", { name: "Yes, that is right" }));
    expect(line()).toHaveTextContent("How far is the image?");
    await user.type(screen.getByLabelText("Your answer in cm"), "abc{Enter}");
    expect(screen.getByRole("alert")).toHaveTextContent(/could not read/);
    expect(line()).toHaveTextContent("Not a number yet");
    await user.type(screen.getByLabelText("Your answer in cm"), "30 cm{Enter}");
    await waitFor(() => expect(line()).toHaveTextContent("Closer means bigger."));
    expect(deps.learnerFake.saved).toHaveLength(1);
  });

  it("shows what was learned and forgets everything on request", async () => {
    const user = userEvent.setup();
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    await typeAndSend(user, "x");
    await user.click(await screen.findByRole("button", { name: "Yes, that is right" }));
    await user.click(within(screen.getByTestId("jv-figure")).getByRole("button", { name: "Zone B" })); // wrong: a mistake is recorded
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
    await user.click(await screen.findByRole("button", { name: "Yes, that is right" }));
    expect(fetchSpy).not.toHaveBeenCalled();
    for (const s of spies) expect(JSON.stringify(s.mock.calls)).not.toContain("secret");
    expect(JSON.stringify({ ...window.localStorage })).not.toContain("secret");
    expect(window.location.href).not.toContain("secret");
  });

  it("has a Captions toggle that hides the drawn line but keeps the live region", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    const caps = screen.getByRole("button", { name: "Captions" });
    expect(caps).toHaveAttribute("aria-pressed", "true");
    await user.click(caps);
    expect(caps).toHaveAttribute("aria-pressed", "false");
    expect(line()).toHaveAttribute("aria-live", "polite");
    expect(line()).toHaveStyle({ visibility: "hidden" });
    expect(window.localStorage.getItem("yt_jarvis_captions")).toBe("0");
  });

  it("keeps Voice off until tapped, then speaks through the browser voice", async () => {
    const user = userEvent.setup();
    const speak = vi.fn();
    vi.stubGlobal("speechSynthesis", { speak, cancel: vi.fn() });
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
    render(<JarvisApp deps={fakeDeps()} />);
    const voice = screen.getByRole("button", { name: "Voice" });
    expect(voice).toHaveAttribute("aria-pressed", "false");
    await typeAndSend(user, "x");
    await screen.findByRole("button", { name: "Yes, that is right" });
    expect(speak).not.toHaveBeenCalled();
    await user.click(voice);
    expect(voice).toHaveAttribute("aria-pressed", "true");
    expect(speak).toHaveBeenCalled();
  });

  it("hides Voice when the voice switch is off", () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_VOICE", "false");
    vi.stubGlobal("speechSynthesis", { speak: vi.fn(), cancel: vi.fn() });
    render(<JarvisApp deps={fakeDeps()} />);
    expect(screen.queryByRole("button", { name: "Voice" })).toBeNull();
  });

  it("renders the microphone only when listening is switched on and supported", () => {
    class Rec { start() {} stop() {} }
    vi.stubGlobal("webkitSpeechRecognition", Rec);
    const { unmount } = render(<JarvisApp deps={fakeDeps()} />);
    expect(screen.queryByRole("button", { name: "Speak your problem" })).toBeNull();
    unmount();
    vi.stubEnv("NEXT_PUBLIC_JARVIS_LISTEN", "true");
    render(<JarvisApp deps={fakeDeps()} />);
    expect(screen.getByRole("button", { name: "Speak your problem" })).toBeInTheDocument();
  });

  it("fills the text box from the transcript only", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_LISTEN", "true");
    let inst: { onresult: (e: unknown) => void } | null = null;
    class Rec {
      onresult: (e: unknown) => void = () => {};
      start() { inst = this; }
      stop() {}
    }
    vi.stubGlobal("SpeechRecognition", Rec);
    const user = userEvent.setup();
    const deps = fakeDeps();
    render(<JarvisApp deps={deps} />);
    await user.click(screen.getByRole("button", { name: "Speak your problem" }));
    inst!.onresult({ results: [[{ transcript: "a candle at 20 cm" }]] });
    await waitFor(() => expect(screen.getByLabelText(/type your problem/i)).toHaveValue("a candle at 20 cm"));
    expect(deps.routed).toEqual([]);
  });

  it("switches off, remembers it, and links to the normal chat", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<JarvisApp deps={fakeDeps()} />);
    const sw = screen.getByRole("checkbox", { name: "Use the guided tutor" });
    expect(sw).toBeChecked();
    await user.click(sw);
    expect(screen.getByTestId("jv-off")).toHaveTextContent("The guided tutor is off");
    expect(screen.getByRole("link", { name: "Go to the Brownie chat" })).toHaveAttribute("href", "/brownie-chat");
    expect(screen.queryByLabelText(/type your problem/i)).toBeNull();
    unmount();
    render(<JarvisApp deps={fakeDeps()} />);
    await waitFor(() => expect(screen.getByTestId("jv-off")).toBeInTheDocument());
    await user.click(screen.getByRole("checkbox", { name: "Use the guided tutor" }));
    expect(await screen.findByLabelText(/type your problem/i)).toBeInTheDocument();
  });

  it("returns to a blank screen from New problem", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await typeAndSend(user, "x");
    await user.click(await screen.findByRole("button", { name: "Yes, that is right" }));
    await user.click(screen.getByRole("button", { name: "New problem" }));
    expect(line()).toHaveTextContent(/Hi, I am Brownie/);
    expect(screen.queryByTestId("jv-you")).toBeNull();
    expect(screen.queryByTestId("jv-figure")).toBeNull();
  });
});

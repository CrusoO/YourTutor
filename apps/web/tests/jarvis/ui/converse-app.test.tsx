import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import type { ConverseFn, ConverseResult } from "@/lib/jarvis/converse";
import { fakeDraw } from "@/lib/jarvis/drawFake";
import { fakeDeps, s } from "./fixtures";

vi.mock("@/lib/jarvis/copy", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/lib/jarvis/copy")>();
  const { TEST_COPY } = await import("./fixtures");
  return { ...o, copy: (say: import("@/lib/jarvis/types").Say) => o.copy(say, { ...o.copyTables(), ...TEST_COPY }) };
});
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

const concept = { kind: "concept" as const, reason: "no_family", say: s("t.hello") };
type Turn = Extract<ConverseResult, { ok: true }>;
const turn = (over: Partial<Turn> = {}): ConverseResult => ({
  ok: true,
  intent: "explain",
  say: ["A rocket pushes gas down.", "So it goes up."],
  actions: [],
  label: "Written by Brownie's AI and not checked by code.",
  ...over,
});
const fakeConverse = (result: ConverseResult = turn()) => vi.fn<ConverseFn>(async () => result);

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_JARVIS_CONVERSE", "true");
  vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
});
afterEach(cleanup);

const say = async (user: ReturnType<typeof userEvent.setup>, text: string) => user.type(await screen.findByLabelText(/type your problem/i), `${text}{Enter}`);

describe("a live conversation turn", () => {
  it("asks once before anything is sent, then answers in Brownie's words with the AI label", async () => {
    const converse = fakeConverse();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse })} />);
    await say(user, "explain me about rockets");
    const notice = await screen.findByTestId("jv-converse-notice");
    expect(notice).toHaveTextContent("sent over the internet to Brownie's AI");
    expect(notice).toHaveTextContent("under 18");
    expect(converse).not.toHaveBeenCalled(); // nothing leaves before the yes
    await user.click(within(notice).getByRole("button", { name: "Yes, turn it on" }));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("A rocket pushes gas down. So it goes up."));
    expect(converse).toHaveBeenCalledTimes(1);
    const [text, ctx] = converse.mock.calls[0];
    expect(text).toBe("explain me about rockets");
    expect(ctx.knownScenes.length).toBeGreaterThan(5); // the model is told which pictures exist
    expect(window.localStorage.getItem("yt_jarvis_converse")).toBe("1");
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("not checked by code");
  });

  it("the line under the message box stops saying nothing is sent once the learner agreed", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse: fakeConverse() })} />);
    expect(await screen.findByText(/Nothing is sent anywhere unless you say yes/)).toBeInTheDocument();
    await say(user, "explain me about rockets");
    await user.click(within(await screen.findByTestId("jv-converse-notice")).getByRole("button", { name: "Yes, turn it on" }));
    await screen.findByText(/read on this device first/);
    expect(screen.queryByText(/Nothing is sent anywhere unless you say yes/)).toBeNull();
  });

  it("does not ask again once the learner said yes, and the next question goes straight through", async () => {
    window.localStorage.setItem("yt_jarvis_converse", "1");
    const converse = fakeConverse();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse })} />);
    await say(user, "why is the sky blue");
    await waitFor(() => expect(converse).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("jv-converse-notice")).toBeNull();
    expect(converse.mock.calls[0][2]).toEqual(expect.any(Array)); // the conversation so far goes with it
  });

  it("a question asked in the middle of a lesson keeps the picture open, so Brownie can point at it", async () => {
    window.localStorage.setItem("yt_jarvis_converse", "1");
    const base = fakeDeps();
    let calls = 0;
    const converse = fakeConverse(turn({ intent: "part", say: ["The valve keeps blood moving one way."] }));
    const user = userEvent.setup();
    render(<JarvisApp deps={{ ...base, converse, route: (t, c) => (++calls === 1 ? base.route(t, c) : concept) }} />);
    await say(user, "first problem");
    await user.click(await screen.findByRole("button", { name: "Yes, that is right" }));
    expect(await screen.findByTestId("jv-figure")).toBeInTheDocument();
    await say(user, "I do not understand this part");
    await waitFor(() => expect(converse).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("The valve keeps blood moving one way."));
    expect(screen.getByTestId("jv-figure")).toBeInTheDocument(); // the picture is still there
  });

  it("a new problem typed in the middle of a lesson still ends the old lesson", async () => {
    window.localStorage.setItem("yt_jarvis_converse", "1");
    const base = fakeDeps();
    const user = userEvent.setup();
    render(<JarvisApp deps={{ ...base, converse: fakeConverse() }} />);
    await say(user, "first problem");
    await user.click(await screen.findByRole("button", { name: "Yes, that is right" }));
    expect(await screen.findByTestId("jv-figure")).toBeInTheDocument();
    await say(user, "second problem");
    await waitFor(() => expect(screen.queryByTestId("jv-figure")).toBeNull());
  });

  it("does what she is asked on the screen as part of her answer, with no extra confirmation line", async () => {
    window.localStorage.setItem("yt_jarvis_converse", "1");
    const converse = fakeConverse(turn({ intent: "smalltalk", say: ["Done, it is dark now."], actions: [{ t: "do", op: "theme_dark" }] }));
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse })} />);
    await say(user, "it hurts my eyes, can you make everything darker");
    await waitFor(() => expect(document.documentElement.getAttribute("data-theme")).toBe("dark"));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Done, it is dark now."));
    expect(screen.getByTestId("jv-thread")).not.toHaveTextContent("Dark mode is on."); // she said it herself, once
    document.documentElement.removeAttribute("data-theme");
  });

  it("a short request is done on the device with no AI call, and she says what she did", async () => {
    window.localStorage.setItem("yt_jarvis_converse", "1");
    const converse = fakeConverse();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ converse })} />);
    await say(user, "dark mode");
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Dark mode is on."));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(converse).not.toHaveBeenCalled();
    document.documentElement.removeAttribute("data-theme");
  });

  it("presses a button that is on the screen when the learner asks for exactly that, and not one that is not", async () => {
    window.localStorage.setItem("yt_jarvis_converse", "1");
    const converse = vi.fn<ConverseFn>(async (_t, ctx) => {
      const physics = ctx.buttons.find((b) => b.label === "Physics");
      return turn({ intent: "open", say: ["Physics it is."], actions: [{ t: "press", id: physics?.id ?? "none" }, { t: "press", id: "delete_everything" }] });
    });
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse })} />);
    await say(user, "I want to do physics today please can we start");
    expect(await screen.findByRole("button", { name: "A lever in 3D" })).toBeInTheDocument(); // the Physics button was pressed for her
    expect(converse.mock.calls[0][1].buttons.length).toBeGreaterThan(2); // she was told which buttons exist
  });

  describe("the thinking sound", () => {
    const stubVoice = () => {
      const spoken: string[] = [];
      vi.stubGlobal("SpeechSynthesisUtterance", class { onend?: () => void; constructor(public text: string) {} });
      vi.stubGlobal("speechSynthesis", { speak: (u: { text: string; onend?: () => void }) => { spoken.push(u.text); setTimeout(() => u.onend?.(), 20); }, cancel: vi.fn(), getVoices: () => [] });
      window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
      return spoken;
    };

    it("says a human 'hmm, let me think' while a slow answer is worked out, then the answer, in that order", async () => {
      window.localStorage.setItem("yt_jarvis_converse", "1");
      const spoken = stubVoice();
      const converse = vi.fn<ConverseFn>(() => new Promise((r) => setTimeout(() => r(turn({ say: ["Carbon links to four things."] })), 1800)));
      const user = userEvent.setup();
      render(<JarvisApp deps={fakeDeps({ route: () => concept, converse })} />);
      await say(user, "explain organic chemistry it is hard");
      await waitFor(() => expect(spoken.length).toBeGreaterThan(0), { timeout: 3000 });
      const { ALL_FILLERS } = await import("@/lib/jarvis/ui/fillers");
      expect(ALL_FILLERS.en.some((f) => f.startsWith(spoken[0]))).toBe(true); // a filler first (the voice says it a sentence at a time)
      expect(spoken[0]).toMatch(/slowly|simple way/); // gentler, because the learner said it is hard
      await waitFor(() => expect(spoken.some((t) => /Carbon links/.test(t))).toBe(true), { timeout: 4000 });
      expect(spoken.findIndex((t) => /Carbon links/.test(t))).toBeGreaterThan(0); // the answer came after it, not instead of it
      vi.unstubAllGlobals();
    });

    it("a very short message gets its answer with no thinking sound, even when the answer is slow", async () => {
      window.localStorage.setItem("yt_jarvis_converse", "1");
      const spoken = stubVoice();
      const converse = vi.fn<ConverseFn>(() => new Promise((r) => setTimeout(() => r(turn({ say: ["Glad that helped."] })), 1500)));
      const user = userEvent.setup();
      render(<JarvisApp deps={fakeDeps({ route: () => concept, converse })} />);
      await say(user, "yes please");
      await waitFor(() => expect(spoken.some((t) => /Glad that helped/.test(t))).toBe(true), { timeout: 6000 });
      const { ALL_FILLERS } = await import("@/lib/jarvis/ui/fillers");
      expect(spoken.filter((t) => ALL_FILLERS.en.some((f) => f.startsWith(t)))).toEqual([]);
      vi.unstubAllGlobals();
    });

    it("says nothing extra when the answer is already there", async () => {
      window.localStorage.setItem("yt_jarvis_converse", "1");
      const spoken = stubVoice();
      const user = userEvent.setup();
      render(<JarvisApp deps={fakeDeps({ route: () => concept, converse: fakeConverse(turn({ say: ["Football is a team game."] })) })} />);
      await say(user, "tell me about my favourite football club");
      await waitFor(() => expect(spoken.some((t) => /Football is a team game/.test(t)), JSON.stringify(spoken)).toBe(true), { timeout: 4000 });
      const { ALL_FILLERS } = await import("@/lib/jarvis/ui/fillers");
      expect(spoken.filter((t) => (ALL_FILLERS.en as readonly string[]).includes(t))).toEqual([]);
      vi.unstubAllGlobals();
    });
  });

  it("with a voice, the sentences appear one by one as they are reached, and all of them show once it has finished", async () => {
    window.localStorage.setItem("yt_jarvis_converse", "1");
    const spoken: Array<{ text: string; onend?: () => void }> = [];
    vi.stubGlobal("SpeechSynthesisUtterance", class { onend?: () => void; constructor(public text: string) {} });
    vi.stubGlobal("speechSynthesis", { speak: (u: { text: string; onend?: () => void }) => spoken.push(u), cancel: vi.fn(), getVoices: () => [] });
    window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
    const converse = fakeConverse(turn({ say: ["First one is here now.", "Second one comes a bit later on.", "Third one closes it all out."] }));
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse })} />);
    await say(user, "tell me about my favourite football club");
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("First one is here now."));
    expect(screen.getByTestId("jv-thread")).not.toHaveTextContent("Third one closes it all out."); // not yet reached
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Second one comes a bit later on."), { timeout: 5000 });
    expect(screen.getByTestId("jv-thread")).not.toHaveTextContent("Third one closes it all out.");
    // the voice stops (finished, or the learner pressed Stop): nothing stays hidden
    for (const u of [...spoken]) u.onend?.();
    await user.click(await screen.findByRole("button", { name: /stop speaking/i }).catch(() => document.body));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Third one closes it all out."), { timeout: 12000 });
    vi.unstubAllGlobals();
  }, 30000);

  it("opens the side board on its own, as a blank whiteboard, when asked (no lesson needed)", async () => {
    window.localStorage.setItem("yt_jarvis_converse", "1");
    const converse = fakeConverse(turn({ intent: "smalltalk", say: ["Here is the board on the right."], actions: [{ t: "stage", mode: "board" }] }));
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse })} />);
    expect(document.getElementById("jv-board")).toBeNull();
    await say(user, "I can not see the board can you open it on the right side please");
    await waitFor(() => expect(document.getElementById("jv-board")).not.toBeNull());
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("Here is the board on the right.");
    // she was told the board can be opened, and that drawing is available
    const ctx = converse.mock.calls[0][1];
    expect(ctx.stages).toContain("board");
  });

  it("opens the board from a short request with no AI at all", async () => {
    const converse = fakeConverse();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ converse })} />);
    await say(user, "open the whiteboard");
    await waitFor(() => expect(document.getElementById("jv-board")).not.toBeNull());
    expect(converse).not.toHaveBeenCalled();
    await user.click(await screen.findByRole("button", { name: "Close the panel" }));
    await waitFor(() => expect(document.getElementById("jv-board")).toBeNull()); // closing a blank board removes the panel
  });

  it("actually draws what the learner asked for, and does not just offer a button", async () => {
    window.localStorage.setItem("yt_jarvis_converse", "1");
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
    const draw = fakeDraw();
    const converse = vi.fn<ConverseFn>(async (_t, ctx) => turn({ intent: "open", say: ["Okay, here comes a drawing of how rain forms."], actions: ctx.canDraw ? [{ t: "draw", topic: "how rain forms" }] : [] }));
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse, draw })} />);
    await say(user, "yes please draw that for me");
    await waitFor(() => expect(draw.calls).toEqual(["how rain forms"])); // drawn straight away, no extra tap
    expect(converse.mock.calls[0][1].canDraw).toBe(true);
  });

  it("stops promising drawings once the server says they are switched off", async () => {
    window.localStorage.setItem("yt_jarvis_converse", "1");
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
    const draw = fakeDraw({ kind: "unavailable", reason: "off" });
    const converse = vi.fn<ConverseFn>(async (_t, ctx) => turn({ intent: "open", say: ["Okay, drawing it now."], actions: ctx.canDraw ? [{ t: "draw", topic: "a rocket" }] : [] }));
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse, draw })} />);
    await say(user, "please draw a rocket for me");
    await waitFor(() => expect(draw.calls).toEqual(["a rocket"]));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent(/switched off here/));
    await say(user, "please draw a rocket again");
    await waitFor(() => expect(converse).toHaveBeenCalledTimes(2));
    expect(converse.mock.calls[0][1].canDraw).toBe(true);
    expect(converse.mock.calls[1][1].canDraw).toBe(false); // she is told, so she does not promise it again
  });

  it("is never asked to draw when drawing is not available", async () => {
    window.localStorage.setItem("yt_jarvis_converse", "1");
    const converse = vi.fn<ConverseFn>(async (_t, ctx) => turn({ say: ["I cannot draw that right now."], actions: ctx.canDraw ? [{ t: "draw", topic: "x" }] : [] }));
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse, draw: undefined })} />);
    await say(user, "draw a rocket");
    await waitFor(() => expect(converse).toHaveBeenCalled());
    expect(converse.mock.calls[0][1].canDraw).toBe(false);
  });

  describe("what the model is told after the learner interrupts", () => {
    const stubUtterances = (autoEnd: boolean) => {
      const utter: Array<{ text: string; onend?: () => void }> = [];
      vi.stubGlobal("SpeechSynthesisUtterance", class { onend?: () => void; constructor(public text: string) {} });
      vi.stubGlobal("speechSynthesis", { speak: (u: { text: string; onend?: () => void }) => { utter.push(u); if (autoEnd) setTimeout(() => u.onend?.(), 15); }, cancel: vi.fn(), getVoices: () => [] });
      window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
      return utter;
    };
    const lines = ["First sentence of the answer.", "Second sentence of the answer.", "Third sentence of the answer."];

    it("marks where she was cut off, so she does not carry on as if everything was heard", async () => {
      window.localStorage.setItem("yt_jarvis_converse", "1");
      stubUtterances(false); // the voice never finishes by itself
      const converse = fakeConverse(turn({ say: lines }));
      const user = userEvent.setup();
      render(<JarvisApp deps={fakeDeps({ route: () => concept, converse })} />);
      await say(user, "tell me about my favourite football club");
      await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("First sentence of the answer."));
      await user.click(await screen.findByRole("button", { name: /stop speaking/i })); // the learner interrupts
      await say(user, "wait what did you just say about the club");
      await waitFor(() => expect(converse).toHaveBeenCalledTimes(2));
      const history = converse.mock.calls[1][2];
      const assistant = [...history].reverse().find((m) => m.role === "assistant")?.content ?? "";
      expect(assistant).toContain("[the learner interrupted here]");
      expect(assistant).toContain("Third sentence of the answer."); // nothing is removed: they can read it
      vi.unstubAllGlobals();
    });

    it("does not mark anything when the whole answer was heard", async () => {
      window.localStorage.setItem("yt_jarvis_converse", "1");
      stubUtterances(true); // every sentence finishes on its own
      const converse = fakeConverse(turn({ say: lines }));
      const user = userEvent.setup();
      render(<JarvisApp deps={fakeDeps({ route: () => concept, converse })} />);
      await say(user, "tell me about my favourite football club");
      await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Third sentence of the answer."), { timeout: 8000 });
      await new Promise((r) => setTimeout(r, 400)); // let the last sentence finish
      await say(user, "and what about the other club down the road");
      await waitFor(() => expect(converse).toHaveBeenCalledTimes(2));
      const assistant = [...converse.mock.calls[1][2]].reverse().find((m) => m.role === "assistant")?.content ?? "";
      expect(assistant).not.toContain("interrupted");
      vi.unstubAllGlobals();
    });
  });

  it("a no keeps the older tap-to-ask flow and sends nothing", async () => {
    const converse = fakeConverse();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse, ask: async () => ({ ok: false, reason: "error" }) })} />);
    await say(user, "explain rockets");
    await user.click(within(await screen.findByTestId("jv-converse-notice")).getByRole("button", { name: "No thanks" }));
    expect(converse).not.toHaveBeenCalled();
    expect(window.localStorage.getItem("yt_jarvis_converse")).toBe("0");
    expect(screen.queryByTestId("jv-converse-notice")).toBeNull();
  });

  it("an either-or question from Brownie shows as tap choices, and a tap is a new message", async () => {
    window.localStorage.setItem("yt_jarvis_converse", "1");
    const converse = fakeConverse(turn({ intent: "clarify", say: ["Do you mean the engine or the fuel?"], actions: [{ t: "ask_back", options: ["The engine", "The fuel"] }] }));
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse })} />);
    await say(user, "rockets");
    await user.click(await screen.findByRole("button", { name: "The engine" }));
    await waitFor(() => expect(converse).toHaveBeenCalledTimes(2));
    expect(converse.mock.calls[1][0]).toBe("The engine");
  });

  it.each([
    ["consent", /Sign up to ask Brownie anything/],
    ["limit", /answered a lot of questions/],
    ["error", /could not answer that just now/],
  ] as const)("says so plainly when it is %s", async (reason, text) => {
    window.localStorage.setItem("yt_jarvis_converse", "1");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse: async () => ({ ok: false, reason }) })} />);
    await say(user, "rockets");
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent(text));
  });
  it("Report a mistake is offered on a live reply, and one tap sends exactly one reason code", async () => {
    window.localStorage.setItem("yt_jarvis_converse", "1");
    const report = vi.fn(async () => true);
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ route: () => concept, converse: fakeConverse(), report })} />);
    await say(user, "why is the sky blue");
    await user.click(await screen.findByRole("button", { name: "Report a mistake" }));
    const chip = await screen.findByRole("button", { name: "The idea is wrong" });
    await user.dblClick(chip); // a second tap must not send a second report
    await waitFor(() => expect(report).toHaveBeenCalledTimes(1));
    expect(report).toHaveBeenCalledWith("wrong_idea");
    expect(screen.queryByRole("button", { name: "The idea is wrong" })).toBeNull();
  });
});

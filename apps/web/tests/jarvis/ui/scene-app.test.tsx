import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import FigureCanvas from "@/components/jarvis/FigureCanvas";
import JarvisApp from "@/components/jarvis/JarvisApp";
import { defaultDeps } from "@/components/jarvis/defaultDeps";
import { fakeDraw } from "@/lib/jarvis/drawFake";
import { fakeAsk } from "@/lib/jarvis/askFake";
import { lineKey, NarrationClips } from "@/lib/jarvis/ui/narration";
import type { Route } from "@/lib/jarvis/types";
import { renderFigure } from "@/lib/jarvis/figures";
import { isAskable, partSay } from "@/lib/jarvis/parts";
import { copy } from "@/lib/jarvis/copy";
import { SCENES } from "@/lib/jarvis/scene/library";
import type { FigureSpec } from "@/lib/jarvis/types";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
});
afterEach(cleanup);

describe("explainer topics in the conversation (real modules, no fakes)", () => {
  it("Biology then the animal cell: the picture builds from the first beat, with an honest not-reviewed note", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={defaultDeps()} />);
    await user.click(screen.getByRole("button", { name: "Biology" }));
    await user.click(await screen.findByRole("button", { name: "The animal cell" }));
    const fig = await screen.findByTestId("jv-figure");
    expect(fig).toHaveAccessibleName("Diagram: Inside an animal cell");
    const thread = screen.getByTestId("jv-thread");
    expect(thread).toHaveTextContent("Let me show you. Watch the picture build as I explain.");
    expect(thread).toHaveTextContent("A subject reviewer has not checked it yet");
    // the title is there at once; parts appear with their beats, so none is drawn before the first beat is spoken
    expect(within(fig).queryByText("Nucleus")).toBeNull();
    expect(fig.textContent).toContain("Inside an animal cell");
  });

  it("does not offer 'Now you try' for an explainer, and lets the learner tap a part to ask about it", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={defaultDeps()} />);
    await user.click(screen.getByRole("button", { name: "Something else" }));
    await user.click(await screen.findByRole("button", { name: "The water cycle" }));
    await screen.findByTestId("jv-figure");
    expect(screen.queryByRole("button", { name: "Now you try" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Ask about the picture" }));
    await waitFor(() => expect(screen.getByTestId("jv-figure").querySelectorAll("[data-part]").length).toBeGreaterThan(0));
  });

  it("every explainer topic in every ready subject starts a scene", async () => {
    for (const [subject, topic] of [["Maths", "How to solve one"], ["Physics", "Series and parallel"], ["Chemistry", "Acids and bases"], ["Something else", "Big inventions"]]) {
      cleanup();
      const user = userEvent.setup();
      render(<JarvisApp deps={defaultDeps()} />);
      await user.click(screen.getByRole("button", { name: subject }));
      await user.click(await screen.findByRole("button", { name: topic }));
      expect(await screen.findByTestId("jv-figure"), topic).toBeInTheDocument();
    }
  });

  it("a topic typed in words starts the matching scene", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={defaultDeps()} />);
    await user.type(await screen.findByLabelText(/type your problem/i), "photosynthesis{Enter}");
    expect(await screen.findByTestId("jv-figure")).toHaveAccessibleName("Diagram: How a plant makes food");
  });
});

describe("3D explainers (no WebGL here, so the flat diagram stands in)", () => {
  it("Physics then a jet engine in 3D starts the scene, with the same tap-to-ask and a not-reviewed note", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={defaultDeps()} />);
    await user.click(screen.getByRole("button", { name: "Physics" }));
    await user.click(await screen.findByRole("button", { name: "A jet engine in 3D" }));
    expect(await screen.findByTestId("jv-figure")).toHaveAccessibleName("Diagram: How a jet engine works");
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("A subject reviewer has not checked it yet");
    await user.click(screen.getByRole("button", { name: "Ask about the picture" }));
    await waitFor(() => expect(screen.getByTestId("jv-figure").querySelectorAll("[data-part]").length).toBeGreaterThan(0));
  });

  it("a plant cell typed in words finds the 3D scene, and a circuit with a bulb finds the 3D circuit", async () => {
    for (const [typed, title] of [["chloroplasts", "Diagram: Inside a plant cell"], ["battery and bulb", "Diagram: A simple electric circuit"]]) {
      cleanup();
      const user = userEvent.setup();
      render(<JarvisApp deps={defaultDeps()} />);
      await user.type(await screen.findByLabelText(/type your problem/i), `${typed}{Enter}`);
      expect(await screen.findByTestId("jv-figure")).toHaveAccessibleName(title);
    }
  });
});

describe("asking about a part by typing", () => {
  it("a message naming a part of the open picture answers like a tap, and one that names none goes on as usual", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={defaultDeps()} />);
    await user.click(screen.getByRole("button", { name: "Physics" }));
    await user.click(await screen.findByRole("button", { name: "A jet engine in 3D" }));
    await screen.findByTestId("jv-figure");
    const scene = SCENES.find((s) => s.id === "jetengine3d")!;
    const part = (scene as unknown as { parts: Array<{ id: string; label: unknown; meaning: unknown }> }).parts.find((p) => /turbine/i.test(copy(p.label as never)))!;
    expect(part, "the jet engine has a turbine part").toBeDefined();
    const before = screen.getByTestId("jv-thread").textContent!.length;
    await user.type(screen.getByLabelText(/type your problem/i), `what does the turbine do{Enter}`);
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent(copy(part.meaning as never)));
    expect(screen.getByTestId("jv-thread").textContent!.length).toBeGreaterThan(before);
    expect(screen.queryByText(/Reading your problem/)).toBeNull(); // answered on the device, not routed as a new problem
  });
});

/** The browser voice finishes sentences one by one: end each in turn until the one we are waiting for has been started. */
async function endUntil(spoken: Array<{ text: string; onend?: () => void }>, wanted: (text: string) => boolean) {
  for (let i = 0; i < 10 && !spoken.some((u) => wanted(u.text)); i++) {
    spoken[spoken.length - 1]?.onend?.();
    await new Promise((r) => setTimeout(r, 80));
  }
}

describe("a beat waits for the voice to finish", () => {
  it("does not start the next sentence while the last one is still being said, and goes on as soon as it ends", async () => {
    const spoken: Array<{ text: string; onend?: () => void }> = [];
    vi.stubGlobal("SpeechSynthesisUtterance", class { onend?: () => void; onerror?: () => void; lang = ""; rate = 1; pitch = 1; voice: unknown; constructor(public text: string) {} });
    vi.stubGlobal("speechSynthesis", { speak: (u: { text: string; onend?: () => void }) => spoken.push(u), cancel: vi.fn(), getVoices: () => [] });
    const user = userEvent.setup();
    render(<JarvisApp deps={defaultDeps()} />);
    await user.click(screen.getByRole("button", { name: "Physics" }));
    await user.click(await screen.findByRole("button", { name: "A lever in 3D" }));
    await waitFor(() => expect(spoken.length).toBeGreaterThan(0)); // Brownie's own intro line is heard first, in full
    await endUntil(spoken, (t) => /stiff bar that can turn/.test(t));
    await waitFor(() => expect(spoken.some((u) => /stiff bar that can turn/.test(u.text))).toBe(true));
    const afterFirst = spoken.length;
    await new Promise((r) => setTimeout(r, 3400)); // longer than the beat's own minimum time
    expect(spoken.slice(afterFirst).some((u) => /fulcrum/.test(u.text))).toBe(false); // the next beat has not started: the voice is still going
    spoken[afterFirst - 1].onend?.(); // the voice finishes the sentence
    await waitFor(() => expect(spoken.slice(afterFirst).some((u) => /fulcrum/.test(u.text))).toBe(true), { timeout: 2000 });
    vi.unstubAllGlobals();
  }, 20000);
});

describe("recorded narration in a scene", () => {
  it("speaks the scene's sentences from the recordings, one after another, and the browser voice is not used", async () => {
    const first = "A lever is a stiff bar that can turn.";
    const second = "It turns around a pivot called the fulcrum.";
    const manifest = { version: 1, voice: "t", model: "t", lines: { [lineKey(first)]: { f: "one.mp3", s: 2 }, [lineKey(second)]: { f: "two.mp3", s: 2 } } };
    const urls: string[] = [];
    const ends: Array<() => void> = [];
    vi.stubGlobal("Audio", class { onended: (() => void) | null = null; onerror: (() => void) | null = null; constructor(public src: string) { urls.push(src); ends.push(() => this.onended?.()); } play() { return Promise.resolve(); } pause() {} });
    const utterances: Array<{ text: string; onend?: () => void }> = [];
    const spoken = { filter: (f: (t: string) => boolean) => utterances.map((u) => u.text).filter(f) };
    vi.stubGlobal("SpeechSynthesisUtterance", class { onend?: () => void; onerror?: () => void; constructor(public text: string) {} });
    vi.stubGlobal("speechSynthesis", { speak: (u: { text: string; onend?: () => void }) => utterances.push(u), cancel: vi.fn(), getVoices: () => [] });
    const clips = new NarrationClips("/narration/en", (async () => ({ ok: true, json: async () => manifest })) as unknown as typeof fetch);
    const user = userEvent.setup();
    render(<JarvisApp deps={{ ...defaultDeps(), clips }} />);
    await user.click(screen.getByRole("button", { name: "Physics" }));
    await user.click(await screen.findByRole("button", { name: "A lever in 3D" }));
    await waitFor(() => expect(utterances.length).toBeGreaterThan(0)); // Brownie's intro line (no recording) is heard first, in full
    for (let i = 0; i < 10 && !urls.includes("/narration/en/one.mp3"); i++) {
      utterances[utterances.length - 1]?.onend?.();
      await new Promise((r) => setTimeout(r, 80));
    }
    await waitFor(() => expect(urls).toContain("/narration/en/one.mp3"));
    expect(urls).not.toContain("/narration/en/two.mp3"); // the second waits for the first to finish
    ends[ends.length - 1]();
    await waitFor(() => expect(urls).toContain("/narration/en/two.mp3"), { timeout: 4000 });
    expect(spoken.filter((t) => /stiff bar|fulcrum/.test(t))).toEqual([]); // never spoken by the browser voice
    vi.unstubAllGlobals();
  }, 20000);
});

describe("the guide cursor", () => {
  const spec: FigureSpec = { id: "scene", params: {}, data: { sceneId: "butterfly" } };
  const view = () => renderFigure(spec, { params: {}, cues: [] });
  const props = { zonesLive: false, onZone: () => undefined, ask: { on: false, askable: (id: string) => isAskable(spec, id), label: (id: string) => copy(partSay(spec, id)!), picked: null, onPart: () => undefined } };

  it("is not there at the start, and flies to the part that just appeared", () => {
    const v = view();
    const { rerender } = render(<FigureCanvas view={v} cues={[]} {...props} />);
    expect(screen.queryByTestId("jv-cursor")).toBeNull();
    rerender(<FigureCanvas view={v} cues={["b0"]} {...props} />);
    const c1 = screen.getByTestId("jv-cursor");
    const first = c1.getAttribute("style");
    rerender(<FigureCanvas view={v} cues={["b0", "b1"]} {...props} />);
    expect(screen.getByTestId("jv-cursor").getAttribute("style")).not.toBe(first);
    rerender(<FigureCanvas view={v} cues={[]} {...props} />); // a new lesson
    expect(screen.queryByTestId("jv-cursor")).toBeNull();
  });
});

describe("Draw it for me (the live planner, with a fake model)", () => {
  const concept: Route = { kind: "concept", reason: "no_family" };
  const deps = (draw = fakeDraw()) => ({ ...defaultDeps(), route: () => concept, ask: fakeAsk(), draw });

  it("is offered with the notice, sends nothing until tapped, then draws the picture labelled as model-written", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
    const draw = fakeDraw();
    const user = userEvent.setup();
    render(<JarvisApp deps={deps(draw)} />);
    await user.type(await screen.findByLabelText(/type your problem/i), "why is the sky blue{Enter}");
    const button = await screen.findByRole("button", { name: "Draw it for me" });
    expect(screen.getByRole("button", { name: "Ask Brownie" })).toBeInTheDocument(); // words are still offered
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("This sends your question to Brownie's AI on our server");
    expect(draw.calls).toEqual([]); // nothing left the device yet
    await user.click(button);
    expect(draw.calls).toEqual(["why is the sky blue"]);
    expect(await screen.findByTestId("jv-figure")).toHaveAccessibleName("Diagram: How rain forms");
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("Brownie's AI wrote this. Nothing checked it");
  });

  it("is not offered when the model switch is off", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={deps()} />);
    await user.type(await screen.findByLabelText(/type your problem/i), "why is the sky blue{Enter}");
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent(/cannot answer|not switched on|chat/i));
    expect(screen.queryByRole("button", { name: "Draw it for me" })).toBeNull();
  });

  it("says so, and offers a retry, when the picture fails its checks", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
    const user = userEvent.setup();
    render(<JarvisApp deps={deps(fakeDraw({ kind: "unavailable", reason: "checks" }))} />);
    await user.type(await screen.findByLabelText(/type your problem/i), "why is the sky blue{Enter}");
    await user.click(await screen.findByRole("button", { name: "Draw it for me" }));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("I could not draw that one"));
    expect(screen.queryByTestId("jv-figure")).toBeNull();
    expect(await screen.findByRole("button", { name: "Try drawing again" })).toBeInTheDocument();
  });

  it("names a refusal and a daily limit plainly", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
    for (const [body, text] of [[{ kind: "out_of_scope" }, "I cannot draw that one"], [{ kind: "unavailable", reason: "daily_limit" }, /limit|later|tomorrow/i]] as const) {
      cleanup();
      const user = userEvent.setup();
      render(<JarvisApp deps={deps(fakeDraw(body))} />);
      await user.type(await screen.findByLabelText(/type your problem/i), "why is the sky blue{Enter}");
      await user.click(await screen.findByRole("button", { name: "Draw it for me" }));
      await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent(text));
    }
  });
});

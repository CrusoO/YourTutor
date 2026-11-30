import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import { NeuralVoice, type NeuralEngine } from "@/lib/jarvis/ui/neural";
import { fakeDeps } from "./fixtures";

vi.mock("@/lib/jarvis/copy", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/lib/jarvis/copy")>();
  const { TEST_COPY } = await import("./fixtures");
  return { ...o, copy: (say: import("@/lib/jarvis/types").Say) => o.copy(say, { ...o.copyTables(), ...TEST_COPY }) };
});
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

const fastEngine = (): NeuralEngine => ({ generate: async () => ({ samples: new Float32Array(4).fill(0.1), rate: 24000 }) });
const slowEngine = (): NeuralEngine => ({
  generate: async () => {
    await new Promise((r) => setTimeout(r, 1300));
    return { samples: new Float32Array(24000).fill(0.1), rate: 24000 };
  },
});

function stubDevice({ cores = 8, isolated = true }: { cores?: number; isolated?: boolean } = {}) {
  vi.stubGlobal("speechSynthesis", { speak: vi.fn(), cancel: vi.fn(), getVoices: () => [] });
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
  vi.stubGlobal("Worker", class {});
  Object.defineProperty(window, "crossOriginIsolated", { value: isolated, configurable: true });
  Object.defineProperty(navigator, "hardwareConcurrency", { value: cores, configurable: true });
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
}

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_JARVIS_NEURAL_VOICE", "true"); // in production the switch must be exactly "true"; tests do not run as `next dev`
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const say = async (user: ReturnType<typeof userEvent.setup>, text: string) => user.type(await screen.findByLabelText(/type your problem/i), `${text}{Enter}`);

describe("the natural voice offer", () => {
  it("is not offered on the first hello, then once after the conversation has started, with the size and the privacy promise", async () => {
    stubDevice();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ neural: new NeuralVoice(async () => fastEngine()) })} />);
    expect(screen.queryByTestId("jv-neural-notice")).toBeNull();
    await say(user, "hi there");
    const notice = await screen.findByTestId("jv-neural-notice");
    expect(notice).toHaveTextContent("about 90 MB");
    expect(notice).toHaveTextContent("sends nothing anywhere");
  });

  it("Download loads it and Brownie says so in the new voice; the offer does not come back", async () => {
    stubDevice();
    const user = userEvent.setup();
    const neural = new NeuralVoice(async () => fastEngine());
    render(<JarvisApp deps={fakeDeps({ neural })} />);
    await say(user, "hi there");
    await user.click(within(await screen.findByTestId("jv-neural-notice")).getByRole("button", { name: "Download" }));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("My natural voice is ready"));
    expect(neural.ready).toBe(true);
    expect(screen.queryByTestId("jv-neural-notice")).toBeNull();
    expect(window.localStorage.getItem("yt_jarvis_neural")).toBe("1");
  });

  it("Not now is remembered: the offer never returns", async () => {
    stubDevice();
    const user = userEvent.setup();
    const neural = new NeuralVoice(async () => fastEngine());
    const { unmount } = render(<JarvisApp deps={fakeDeps({ neural })} />);
    await say(user, "hi there");
    await user.click(within(await screen.findByTestId("jv-neural-notice")).getByRole("button", { name: "Not now" }));
    expect(screen.queryByTestId("jv-neural-notice")).toBeNull();
    unmount();
    render(<JarvisApp deps={fakeDeps({ neural })} />);
    await say(user, "hi there");
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Hello there."));
    expect(screen.queryByTestId("jv-neural-notice")).toBeNull();
    expect(neural.state).toBe("idle"); // nothing was downloaded
  });

  it("is never offered on a device that cannot run it, and nothing is downloaded", async () => {
    for (const device of [{ cores: 2 }, { isolated: false }]) {
      cleanup();
      stubDevice(device);
      const user = userEvent.setup();
      const neural = new NeuralVoice(async () => fastEngine());
      render(<JarvisApp deps={fakeDeps({ neural })} />);
      await say(user, "hi there");
      await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Hello there."));
      expect(screen.queryByTestId("jv-neural-notice")).toBeNull();
      expect(neural.state).toBe("idle");
    }
  });

  it("is never offered when the natural-voice switch is off", async () => {
    stubDevice();
    vi.stubEnv("NEXT_PUBLIC_JARVIS_NEURAL_VOICE", "false");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ neural: new NeuralVoice(async () => fastEngine()) })} />);
    await say(user, "hi there");
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Hello there."));
    expect(screen.queryByTestId("jv-neural-notice")).toBeNull();
  });

  it("loads quietly for a learner who said yes before, with no offer", async () => {
    stubDevice();
    window.localStorage.setItem("yt_jarvis_neural", "1");
    const neural = new NeuralVoice(async () => fastEngine());
    render(<JarvisApp deps={fakeDeps({ neural })} />);
    await waitFor(() => expect(neural.ready).toBe(true));
    expect(screen.queryByTestId("jv-neural-notice")).toBeNull();
  });

  it("keeps the browser voice and says so plainly when the speed check fails", async () => {
    stubDevice();
    const user = userEvent.setup();
    const neural = new NeuralVoice(async () => slowEngine());
    render(<JarvisApp deps={fakeDeps({ neural })} />);
    await say(user, "hi there");
    await user.click(within(await screen.findByTestId("jv-neural-notice")).getByRole("button", { name: "Download" }));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("a little slow for my natural voice"), { timeout: 12000 });
    expect(neural.ready).toBe(false);
  }, 30000);
});

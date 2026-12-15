import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import { LocalAsr, type AsrEngine, type Capture } from "@/lib/jarvis/ui/local-listen";
import { fakeDeps } from "./fixtures";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
vi.mock("@/lib/jarvis/copy", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/lib/jarvis/copy")>();
  const { TEST_COPY } = await import("./fixtures");
  return { ...o, copy: (say: import("@/lib/jarvis/types").Say) => o.copy(say, { ...o.copyTables(), ...TEST_COPY }) };
});

/** The browser's recogniser, failing the way Edge does when its speech service cannot be reached. */
class NetworkFailRec {
  static starts = 0;
  lang = "";
  interimResults = false;
  continuous = false;
  onresult: unknown = null;
  onerror: ((e: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  start() {
    NetworkFailRec.starts += 1;
    setTimeout(() => {
      this.onerror?.({ error: "network" });
      this.onend?.();
    }, 0);
  }
  stop() {}
  abort() {}
}

const engine = (text: string): AsrEngine => ({ transcribe: async () => text });
const sentence = () => [...Array(3).fill(0.002), ...Array(6).fill(0.08), ...Array(10).fill(0.002)];
function fakeCapture(): Capture {
  let said = false;
  return {
    open: async (onFrame) => {
      // The learner says one sentence. Any later round of listening hears nothing: a second sentence would keep restarting the pause
      // before the send, and on a slow machine the send would then never come.
      if (said) return () => {};
      said = true;
      const script = sentence();
      const t = setInterval(() => onFrame(new Float32Array(2048).fill(script.length ? script.shift()! : 0.001), 16000), 1);
      return () => clearInterval(t);
    },
  };
}

function stubBrowser(withRecognition = true) {
  vi.stubGlobal("speechSynthesis", { speak: vi.fn(), cancel: vi.fn(), getVoices: () => [] });
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
  vi.stubGlobal("Worker", class {});
  if (withRecognition) vi.stubGlobal("webkitSpeechRecognition", NetworkFailRec);
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: vi.fn() }, configurable: true });
  window.localStorage.setItem("yt_jarvis_mic_ok", "1");
}

beforeEach(() => {
  window.localStorage.clear();
  NetworkFailRec.starts = 0;
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_JARVIS_LISTEN", "true");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("when the browser's listening service cannot be reached", () => {
  it("offers to listen on this device, and after Download the learner's sentence is heard and sent", async () => {
    stubBrowser();
    const user = userEvent.setup();
    const local = new LocalAsr("m", async () => engine("hi there"));
    const deps = fakeDeps({ local, capture: fakeCapture() });
    render(<JarvisApp deps={deps} />);
    await user.click(await screen.findByRole("button", { name: "Talk to Brownie" }));
    const notice = await screen.findByTestId("jv-local-notice");
    expect(notice).toHaveTextContent("never leaves this device");
    expect(notice).toHaveTextContent("about 40 MB");
    expect(screen.getByRole("button", { name: "Talk to Brownie" })).toBeInTheDocument(); // the mic is not taken away
    await user.click(within(notice).getByRole("button", { name: "Download" }));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent("Ready. I am listening."));
    await waitFor(() => expect(screen.getByTestId("jv-you")).toHaveTextContent("hi there"), { timeout: 15000 }); // a slow machine needs time for the model, the pause and the send
    expect(window.localStorage.getItem("yt_jarvis_local_listen")).toBe("1");
  }, 30_000);

  it("Not now takes the mic away, as before, and the learner can still type", async () => {
    stubBrowser();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ local: new LocalAsr("m", async () => engine("x")), capture: fakeCapture() })} />);
    await user.click(await screen.findByRole("button", { name: "Talk to Brownie" }));
    await user.click(within(await screen.findByTestId("jv-local-notice")).getByRole("button", { name: "Not now" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Talk to Brownie" })).toBeNull());
    expect(screen.getByTestId("jv-thread")).toHaveTextContent("listening service did not answer");
    expect(screen.getByLabelText(/type your problem/i)).toBeInTheDocument();
  });

  it("goes straight to on-device listening for a learner who said yes before, with no browser service", async () => {
    stubBrowser();
    window.localStorage.setItem("yt_jarvis_local_listen", "1");
    const user = userEvent.setup();
    const local = new LocalAsr("m", async () => engine("good morning"));
    render(<JarvisApp deps={fakeDeps({ local, capture: fakeCapture() })} />);
    await user.click(await screen.findByRole("button", { name: "Talk to Brownie" }));
    await waitFor(() => expect(screen.getByTestId("jv-you")).toHaveTextContent("good morning"), { timeout: 15000 }); // a slow machine needs time for the model, the pause and the send
    expect(NetworkFailRec.starts).toBe(0); // the browser's service was not even tried
    expect(screen.queryByTestId("jv-local-notice")).toBeNull();
  }, 30_000);
});

describe("a browser with no speech recognition at all", () => {
  it("still shows the mic, and the first tap offers on-device listening (no 'may be sent to its maker' notice)", async () => {
    stubBrowser(false);
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ local: new LocalAsr("m", async () => engine("x")), capture: fakeCapture() })} />);
    await user.click(await screen.findByRole("button", { name: "Talk to Brownie" }));
    expect(await screen.findByTestId("jv-local-notice")).toBeInTheDocument();
    expect(screen.queryByTestId("jv-mic-notice")).toBeNull();
  });

  it("shows no mic when the device cannot run on-device listening either", async () => {
    stubBrowser(false);
    Object.defineProperty(navigator, "mediaDevices", { value: undefined, configurable: true });
    render(<JarvisApp deps={fakeDeps({ local: new LocalAsr("m", async () => engine("x")) })} />);
    await screen.findByLabelText(/type your problem/i);
    expect(screen.queryByRole("button", { name: "Talk to Brownie" })).toBeNull();
  });
});

describe("Hindi and the on-device model", () => {
  it("does not switch to Hindi when only the on-device model is available, and says why", async () => {
    stubBrowser(false); // no browser service: the on-device model is the only listener
    window.localStorage.setItem("yt_jarvis_local_listen", "1");
    const user = userEvent.setup();
    const transcribe = vi.fn(async () => "x");
    render(<JarvisApp deps={fakeDeps({ local: new LocalAsr("m", async () => ({ transcribe })), capture: fakeCapture() })} />);
    await user.click(await screen.findByTestId("jv-miclang"));
    expect(await screen.findByText(/Listening in Hindi needs your browser's own listening service/)).toBeInTheDocument();
    expect(screen.getByTestId("jv-miclang")).toHaveTextContent("EN"); // still English
    expect(transcribe).not.toHaveBeenCalled();
  });

  it("stays on English if Hindi was left on from an earlier visit", async () => {
    stubBrowser(false);
    window.localStorage.setItem("yt_jarvis_local_listen", "1");
    window.localStorage.setItem("yt_jarvis_mic_lang", "1");
    const user = userEvent.setup();
    const transcribe = vi.fn(async () => "x");
    render(<JarvisApp deps={fakeDeps({ local: new LocalAsr("m", async () => ({ transcribe })), capture: fakeCapture() })} />);
    await user.click(await screen.findByRole("button", { name: "Talk to Brownie" }));
    expect(await screen.findByText(/Listening in Hindi needs your browser's own listening service/)).toBeInTheDocument();
    expect(transcribe).not.toHaveBeenCalled();
  });
});

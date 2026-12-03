import { cleanup, render, screen, within } from "@testing-library/react";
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

function stubDevice() {
  vi.stubGlobal("speechSynthesis", { speak: vi.fn(), cancel: vi.fn(), getVoices: () => [] });
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as typeof window.matchMedia;
}

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const say = async (user: ReturnType<typeof userEvent.setup>, text: string) => user.type(await screen.findByLabelText(/type your problem/i), `${text}{Enter}`);

describe("the notice before the made-to-order voice", () => {
  it("is not shown when the build has not turned the voice on", async () => {
    stubDevice();
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await say(user, "hi there");
    expect(screen.queryByTestId("jv-live-notice")).toBeNull();
  });

  it("says where the sentences go, asks minors for a guardian's OK, and remembers a yes", async () => {
    stubDevice();
    vi.stubEnv("NEXT_PUBLIC_LIVE_VOICE", "1");
    vi.stubEnv("NEXT_PUBLIC_LIVE_VOICE_MONTHLY_CHARS", "1000");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    const notice = await screen.findByTestId("jv-live-notice"); // asked at the start, before the welcome is spoken
    expect(notice).toHaveTextContent("never anything you type");
    expect(notice).toHaveTextContent("sent over the internet to a speech service");
    expect(notice).toHaveTextContent("under 18");
    await user.click(within(notice).getByRole("button", { name: "Yes, a man's voice" }));
    expect(screen.queryByTestId("jv-live-notice")).toBeNull();
    expect(window.localStorage.getItem("yt_jarvis_live_voice")).toBe("1");
  });

  it("lets the learner pick a woman's voice at the start, remembers it, and can switch later", async () => {
    stubDevice();
    vi.stubEnv("NEXT_PUBLIC_LIVE_VOICE", "1");
    vi.stubEnv("NEXT_PUBLIC_LIVE_VOICE_MONTHLY_CHARS", "1000");
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    const notice = await screen.findByTestId("jv-live-notice");
    await user.click(within(notice).getByRole("button", { name: "Yes, a woman's voice" }));
    expect(window.localStorage.getItem("yt_jarvis_voice_gender")).toBe("female");
    const pick = await screen.findByTestId("jv-voicepick");
    expect(pick).toHaveTextContent("Voice: woman");
    await user.click(pick);
    expect(window.localStorage.getItem("yt_jarvis_voice_gender")).toBe("male");
    expect(screen.getByTestId("jv-voicepick")).toHaveTextContent("Voice: man");
  });

  it("No thanks is remembered: nothing at the start, but when Brownie would be silent she asks once more, then not again this visit", async () => {
    stubDevice();
    vi.stubEnv("NEXT_PUBLIC_BROWSER_VOICE", "0"); // as in the product: no browser voice, so a line with no other voice is silent
    vi.stubEnv("NEXT_PUBLIC_LIVE_VOICE", "1");
    vi.stubEnv("NEXT_PUBLIC_LIVE_VOICE_MONTHLY_CHARS", "1000");
    const user = userEvent.setup();
    const { unmount } = render(<JarvisApp deps={fakeDeps()} />);
    await user.click(within(await screen.findByTestId("jv-live-notice")).getByRole("button", { name: "No thanks" }));
    expect(window.localStorage.getItem("yt_jarvis_live_voice")).toBe("0");
    unmount();
    render(<JarvisApp deps={fakeDeps()} />);
    expect(screen.queryByTestId("jv-live-notice")).toBeNull(); // not at the start: the learner already answered
    await say(user, "hi again");
    const again = await screen.findByTestId("jv-live-notice"); // a reply with no voice to be heard in: ask once, plainly
    await user.click(within(again).getByRole("button", { name: "No thanks" }));
    await say(user, "hi once more");
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByTestId("jv-live-notice")).toBeNull(); // only once per visit
  });
});

describe("the welcome and the live voice", () => {
  it("is held until the choice, then spoken with the live voice (a request goes out, no recording plays)", async () => {
    stubDevice();
    vi.stubEnv("NEXT_PUBLIC_LIVE_VOICE", "1");
    vi.stubEnv("NEXT_PUBLIC_LIVE_VOICE_MONTHLY_CHARS", "1000");
    const asked: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (String(url).includes("/voice/speak")) {
        asked.push(String(init?.body));
        return new Response(new Blob(["x"]), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    }));
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps({ intro: true })} />);
    const notice = await screen.findByTestId("jv-live-notice");
    await new Promise((r) => setTimeout(r, 300));
    expect(asked).toEqual([]); // nothing is sent before the choice
    await user.click(within(notice).getByRole("button", { name: "Yes, a man's voice" }));
    await vi.waitFor(() => expect(asked.length).toBeGreaterThan(0), { timeout: 5000 });
    expect(asked[0]).toContain("Brownie");
  });
});

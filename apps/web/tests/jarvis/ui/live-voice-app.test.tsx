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
    expect(screen.queryByTestId("jv-live-notice")).toBeNull(); // never on the first hello
    await say(user, "hi there");
    const notice = await screen.findByTestId("jv-live-notice");
    expect(notice).toHaveTextContent("never anything you type");
    expect(notice).toHaveTextContent("speech service in India");
    expect(notice).toHaveTextContent("under 18");
    await user.click(within(notice).getByRole("button", { name: "Yes, turn it on" }));
    expect(screen.queryByTestId("jv-live-notice")).toBeNull();
    expect(window.localStorage.getItem("yt_jarvis_live_voice")).toBe("1");
  });

  it("No thanks is remembered and the notice does not return", async () => {
    stubDevice();
    vi.stubEnv("NEXT_PUBLIC_LIVE_VOICE", "1");
    vi.stubEnv("NEXT_PUBLIC_LIVE_VOICE_MONTHLY_CHARS", "1000");
    const user = userEvent.setup();
    const { unmount } = render(<JarvisApp deps={fakeDeps()} />);
    await say(user, "hi there");
    await user.click(within(await screen.findByTestId("jv-live-notice")).getByRole("button", { name: "No thanks" }));
    expect(window.localStorage.getItem("yt_jarvis_live_voice")).toBe("0");
    unmount();
    render(<JarvisApp deps={fakeDeps()} />);
    await say(user, "hi again");
    expect(screen.queryByTestId("jv-live-notice")).toBeNull();
  });
});

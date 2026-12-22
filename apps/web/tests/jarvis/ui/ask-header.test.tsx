import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChatTop from "@/components/jarvis/ChatTop";
import ProgressTrack from "@/components/jarvis/ProgressTrack";
import YourWay from "@/components/jarvis/YourWay";
import JarvisApp from "@/components/jarvis/JarvisApp";
import { Thread } from "@/components/jarvis/Thread";
import { fakeDeps, lesson } from "./fixtures";

vi.mock("@/lib/jarvis/copy", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/lib/jarvis/copy")>();
  const { TEST_COPY } = await import("./fixtures");
  return { ...o, copy: (say: import("@/lib/jarvis/types").Say) => o.copy(say, { ...o.copyTables(), ...TEST_COPY }) };
});
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the Ask header (UI polish step 5)", () => {
  it("names the page with one heading and keeps the steps, the Your way bar and the menu in the header", () => {
    render(
      <ChatTop
        tags={[]}
        status="Brownie is here"
        unchecked={false}
        track={<ol aria-label="Lesson progress"><li>Guess</li></ol>}
        way={<div role="group" aria-label="Your way" />}
        menu={<button type="button">More</button>}
      />,
    );
    const top = screen.getByTestId("jv-top");
    expect(within(top).getByRole("heading", { level: 1, name: "Ask Brownie" })).toBeInTheDocument();
    expect(within(top).getByRole("list", { name: "Lesson progress" })).toBeInTheDocument();
    expect(within(top).getByRole("group", { name: "Your way" })).toBeInTheDocument();
    expect(within(top).getByRole("button", { name: "More" })).toBeInTheDocument();
  });

  it("shows a 3D topic as a smaller heading under the page title", () => {
    render(<ChatTop topic="The heart" tags={["biology"]} status="" unchecked={true} />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 2, name: "The heart" })).toBeInTheDocument();
    expect(screen.getByTestId("jv-unchecked")).toBeInTheDocument();
  });
});

describe("the step chips", () => {
  it("are chips with the current one marked, done ones carrying a word for screen readers", () => {
    render(<ProgressTrack lesson={lesson("figure")} phase="reveal" />);
    const track = screen.getByTestId("jv-track");
    const chips = within(track).getAllByRole("listitem");
    expect(chips.length).toBeGreaterThanOrEqual(2);
    expect(chips.filter((c) => c.getAttribute("aria-current") === "step")).toHaveLength(1);
    expect(within(track).getByText("Guess").closest("li")).toHaveClass("done");
    expect(within(track).getByText("done")).toHaveClass("jv-sr");
  });
});

describe("Your way", () => {
  it("offers only what exists: voice on or off and slower or normal", () => {
    const onVoice = vi.fn();
    const onSlow = vi.fn();
    render(<YourWay voice={{ on: true, onToggle: onVoice }} slow={{ on: false, onToggle: onSlow }} />);
    const bar = screen.getByRole("group", { name: "Your way" });
    const buttons = within(bar).getAllByRole("button");
    expect(buttons).toHaveLength(2);
    expect(within(bar).getByRole("button", { name: "Voice on" })).toHaveAttribute("aria-pressed", "true");
    expect(within(bar).getByRole("button", { name: "Slower" })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(within(bar).getByRole("button", { name: "Voice on" }));
    fireEvent.click(within(bar).getByRole("button", { name: "Slower" }));
    expect(onVoice).toHaveBeenCalledTimes(1);
    expect(onSlow).toHaveBeenCalledTimes(1);
  });

  it("renders nothing when there is no voice to change", () => {
    const { container } = render(<YourWay voice={null} slow={null} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("the chosen answer", () => {
  it("is a success chip and still reads \"You chose: ...\" as one line", () => {
    render(<Thread msgs={[{ id: 1, who: "echo", text: "You chose: Between F and 2F" }]} thinking={null} />);
    const echo = screen.getByTestId("jv-echo");
    expect(echo.textContent).toBe("You chose: Between F and 2F");
    expect(echo.querySelector(".jv-chip-ok")?.textContent).toBe("Between F and 2F");
  });
});

describe("the Ask screen header in the app", () => {
  it("has one h1, the steps live in the header and never inside the thread, and Slower is saved on this device", async () => {
    const user = userEvent.setup();
    // voice must exist for the bar to show
    vi.stubGlobal("speechSynthesis", { speak: vi.fn(), cancel: vi.fn(), getVoices: () => [] });
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
    render(<JarvisApp deps={fakeDeps()} />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const box = await screen.findByLabelText(/type your problem/i);
    await user.type(box, "x{Enter}");
    await user.click(await screen.findByRole("button", { name: "Yes, that is right" }));
    const track = await screen.findByTestId("jv-track");
    expect(screen.getByTestId("jv-top").contains(track)).toBe(true);
    expect(screen.getByTestId("jv-thread").contains(track)).toBe(false);
    const slower = await screen.findByRole("button", { name: "Slower" });
    await user.click(slower);
    expect(window.localStorage.getItem("yt_jarvis_slow")).toBe("1");
    expect(slower).toHaveAttribute("aria-pressed", "true");
  });
});

describe("the video tab in the app", () => {
  it("shows the empty state today, because nothing sets a video address yet", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={fakeDeps()} />);
    await user.type(await screen.findByLabelText(/type your problem/i), "x{Enter}");
    await user.click(await screen.findByRole("button", { name: "Yes, that is right" }));
    await user.click(await screen.findByRole("tab", { name: "Video" }));
    expect(screen.getByTestId("jv-video")).toHaveAttribute("data-state", "empty");
    expect(screen.getByRole("heading", { name: "No video for this topic yet" })).toBeInTheDocument();
    expect(screen.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", "jv-tab-video");
  });
});

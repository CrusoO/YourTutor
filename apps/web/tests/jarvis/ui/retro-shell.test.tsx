import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ChatTop from "@/components/jarvis/ChatTop";
import Rail from "@/components/jarvis/Rail";
import { resetComfortStore } from "@/lib/comfort";

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-theme");
  window.localStorage.clear();
  resetComfortStore();
});

/** The retro layout's two new pieces: the rail and the top of the conversation. */
describe("the rail", () => {
  it("has home, Ask (a new question), the sections that are not built yet, a theme switch and Sign in", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} })); // a real browser has it; jsdom does not
    const onNew = vi.fn();
    render(<Rail onNew={onNew} />);
    expect(screen.getByRole("link", { name: "Brownie home" }).getAttribute("href")).toBe("/ask");
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    expect(onNew).toHaveBeenCalledTimes(1);
    for (const name of ["Learn", "Practice", "Progress"]) expect((screen.getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(true); // shown honestly, not pretending to work
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login");
    // the theme switch is a small menu: Light, Dark and Match my device (the same setting as Comfort in Settings)
    const pick = (name: string) => {
      fireEvent.click(screen.getByRole("button", { name: "Theme" }));
      fireEvent.click(screen.getByRole("menuitemradio", { name }));
    };
    pick("Dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    pick("Light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    pick("Match my device");
    expect(document.documentElement.getAttribute("data-theme")).toBe("auto");
    fireEvent.click(screen.getByRole("button", { name: "Theme" }));
    expect(screen.getByRole("menuitemradio", { name: /Match my device/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("menuitemradio", { name: "Dark" })).toHaveAttribute("aria-checked", "false");
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    vi.unstubAllGlobals();
  });
});

describe("the top of the conversation", () => {
  it("shows the page title, the topic and its tags, and says honestly when the picture has not been checked", () => {
    render(<ChatTop topic="How the heart pumps blood" tags={["biology", "3d-lesson"]} unchecked status="Brownie is here" />);
    expect(screen.getByRole("heading", { level: 1, name: "Ask Brownie" })).toBeDefined();
    expect(screen.getByRole("heading", { level: 2, name: "How the heart pumps blood" })).toBeDefined();
    expect(screen.getByText("biology")).toBeDefined();
    expect(screen.getByText("3d-lesson")).toBeDefined();
    expect(screen.getByTestId("jv-unchecked").textContent).toContain("Not yet checked");
    expect(screen.queryByTestId("jv-status")).toBeNull(); // one pill: the honest label wins over the status
  });
  it("shows no badge for a checked picture, and no tabs (Practice and Progress are in the rail)", () => {
    render(<ChatTop tags={[]} unchecked={false} status="Brownie is here" />);
    expect(screen.queryByTestId("jv-unchecked")).toBeNull();
    expect(screen.getByTestId("jv-status").textContent).toContain("Brownie is here");
    expect(screen.queryByRole("button", { name: "Practice" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Notes" })).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Ask Brownie" })).toBeDefined();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull(); // no topic, so the title is not repeated
  });
});

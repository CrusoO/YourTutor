import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ChatTop from "@/components/jarvis/ChatTop";
import Rail from "@/components/jarvis/Rail";

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-theme");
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
    fireEvent.click(screen.getByRole("button", { name: "Switch between light and dark" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark"); // from the light default to dark
    fireEvent.click(screen.getByRole("button", { name: "Switch between light and dark" }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    vi.unstubAllGlobals();
  });
});

describe("the top of the conversation", () => {
  it("shows the title and tags, and says honestly when the picture has not been checked", () => {
    render(<ChatTop title="How the heart pumps blood" tags={["biology", "3d-lesson"]} unchecked status="Brownie is here" />);
    expect(screen.getByRole("heading", { name: "How the heart pumps blood" })).toBeDefined();
    expect(screen.getByText("biology")).toBeDefined();
    expect(screen.getByText("3d-lesson")).toBeDefined();
    expect(screen.getByTestId("jv-unchecked").textContent).toContain("Not yet checked");
    expect(screen.queryByTestId("jv-status")).toBeNull(); // one pill: the honest label wins over the status
  });
  it("shows no badge for a checked picture, and no tabs (Practice and Progress are in the rail)", () => {
    render(<ChatTop title="Ask Brownie" tags={[]} unchecked={false} status="Brownie is here" subtitle="Explains it." />);
    expect(screen.queryByTestId("jv-unchecked")).toBeNull();
    expect(screen.getByTestId("jv-status").textContent).toContain("Brownie is here");
    expect(screen.queryByRole("button", { name: "Practice" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Notes" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Ask Brownie" })).toBeDefined(); // the last word is set in the accent italic
  });
});

describe("the title", () => {
  it("sets the last word in the accent italic, and leaves a one-word title alone", () => {
    const { container, rerender } = render(<ChatTop title="Why does a bulb glow?" tags={[]} unchecked={false} status="Brownie is here" />);
    expect(container.querySelector("h2 em")?.textContent).toBe("glow?");
    rerender(<ChatTop title="Light" tags={[]} unchecked={false} status="Brownie is here" />);
    expect(container.querySelector("h2 em")).toBeNull();
  });
});

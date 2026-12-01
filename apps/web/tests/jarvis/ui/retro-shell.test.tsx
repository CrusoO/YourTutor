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
  it("has home, a new-question button that works, and a theme switch", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} })); // a real browser has it; jsdom does not
    const onNew = vi.fn();
    render(<Rail onNew={onNew} />);
    expect(screen.getByRole("link", { name: "Brownie home" }).getAttribute("href")).toBe("/brownie-chat");
    fireEvent.click(screen.getByRole("button", { name: "New question" }));
    expect(onNew).toHaveBeenCalledTimes(1);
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
    expect(screen.getByText("#biology")).toBeDefined();
    expect(screen.getByText("#3d-lesson")).toBeDefined();
    expect(screen.getByTestId("jv-unchecked").textContent).toContain("Not yet checked");
    expect(screen.queryByTestId("jv-status")).toBeNull(); // one pill: the honest label wins over the status
  });
  it("shows no badge for a checked picture, and does not pretend Practice and Notes work", () => {
    render(<ChatTop title="Ask Brownie" tags={[]} unchecked={false} status="Brownie is here" subtitle="Explains it." />);
    expect(screen.queryByTestId("jv-unchecked")).toBeNull();
    expect(screen.getByTestId("jv-status").textContent).toContain("Brownie is here");
    expect((screen.getByRole("button", { name: "Practice" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Notes" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText("Chat").getAttribute("aria-current")).toBe("page");
  });
});

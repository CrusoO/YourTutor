import { readFileSync } from "node:fs";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import BrownieLanding from "../app/brownie/Landing";
import { COMFORT_KEY, resetComfortStore } from "../lib/comfort";
import { legalLinks } from "../lib/legal-copy";

const read = (file: string) => readFileSync(file, "utf8");

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState({}, "", "/");
  document.documentElement.setAttribute("data-theme", "light");
  resetComfortStore();
});
afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("data-theme");
});

describe("the landing page", () => {
  it("opens with the promise, one filled action, and a way in without signing up", () => {
    render(<BrownieLanding />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("A tutor that learns you first.");
    const tries = screen.getAllByRole("link", { name: "Try one question" });
    for (const link of tries) expect(link).toHaveAttribute("href", "/brownie-chat");
    expect(screen.getByRole("link", { name: "Ask Brownie" })).toHaveAttribute("href", "/brownie-chat");
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    expect(screen.getAllByText("No sign-up. Brownie is an AI and can make mistakes.").length).toBeGreaterThan(0);
  });

  it("shows one frame four ways, with the arrow keys moving between the tabs", async () => {
    render(<BrownieLanding />);
    const list = screen.getByRole("tablist", { name: "Show me as" });
    const tabs = within(list).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Picture", "Video", "Steps", "Talk"]);
    expect(screen.getByRole("tab", { name: "Video" })).toHaveAttribute("aria-selected", "true");
    expect(within(screen.getByRole("tabpanel")).getByRole("img")).toHaveAccessibleName(/sample video frame/i);
    await userEvent.click(screen.getByRole("tab", { name: "Video" }));
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Steps" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("I = 0.2 A");
    expect(screen.getByRole("tab", { name: "Steps" })).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Picture" })).toHaveAttribute("aria-selected", "true");
    // a sample is said to be a sample
    expect(screen.getByText("A scripted sample, not a live answer.")).toBeInTheDocument();
  });

  it("has a theme switch with Light, Dark and Match my device; only a pick is saved as a theme", async () => {
    render(<BrownieLanding />);
    expect(window.localStorage.getItem(COMFORT_KEY)).toBeNull();
    await userEvent.click(screen.getByTestId("landing-theme-toggle"));
    const menu = screen.getByRole("menu", { name: "Theme" });
    expect(within(menu).getAllByRole("menuitemradio").map((i) => i.textContent?.replace("✓", ""))).toEqual(["Light", "Dark", "Match my device"]);
    expect(within(menu).getByRole("menuitemradio", { name: /Light/ })).toHaveAttribute("aria-checked", "true");
    // opening the menu is not a choice
    expect(window.localStorage.getItem(COMFORT_KEY)).toBeNull();
    await userEvent.click(within(menu).getByRole("menuitemradio", { name: /Dark/ }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(JSON.parse(window.localStorage.getItem(COMFORT_KEY) ?? "{}").theme).toBe("dark");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByTestId("landing-theme-toggle")).toHaveFocus();
    await userEvent.click(screen.getByTestId("landing-theme-toggle"));
    await userEvent.click(screen.getByRole("menuitemradio", { name: /Match my device/ }));
    expect(document.documentElement.getAttribute("data-theme")).toBe("auto");
    expect(JSON.parse(window.localStorage.getItem(COMFORT_KEY) ?? "{}").theme).toBe("auto");
  });

  it("closes the theme menu with Escape and gives focus back", async () => {
    render(<BrownieLanding />);
    await userEvent.click(screen.getByTestId("landing-theme-toggle"));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByTestId("landing-theme-toggle")).toHaveFocus();
  });

  it("has one English menu, and Hindi is shown as coming and cannot be chosen", async () => {
    render(<BrownieLanding />);
    await userEvent.click(screen.getByRole("button", { name: "Language: English" }));
    const menu = screen.getByRole("menu", { name: "Language" });
    expect(within(menu).getByRole("menuitemradio", { name: /English/ })).toHaveAttribute("aria-checked", "true");
    expect(within(menu).getByTestId("landing-language-hi")).toBeDisabled();
    expect(within(menu).getByTestId("landing-language-hi")).toHaveTextContent("हिन्दी · coming");
  });

  it("the voice section changes the status line, offers no Faster, and shows Hindi as coming", async () => {
    render(<BrownieLanding />);
    expect(screen.getByTestId("voice-status")).toHaveTextContent("Listening · slower · simpler words");
    await userEvent.click(screen.getByTestId("voice-pace-normal"));
    expect(screen.getByTestId("voice-status")).toHaveTextContent("Listening · normal · simpler words");
    expect(screen.queryByRole("button", { name: "Faster" })).toBeNull();
    expect(screen.getByTestId("voice-hindi")).toBeDisabled();
    expect(screen.getByTestId("voice-hindi")).toHaveTextContent("हिन्दी · coming");
  });

  it("the heart drawing has X-ray and Focus toggles and no control that does nothing", async () => {
    render(<BrownieLanding />);
    const xray = screen.getByTestId("heart-xray");
    expect(xray).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(xray);
    expect(xray).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("img", { name: /drawing of a heart with the left ventricle highlighted/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rotate" })).toBeNull();
  });

  it("says what is live, in testing and coming next, with the sciences as coming next", () => {
    render(<BrownieLanding />);
    const plan = screen.getByTestId("plan");
    expect(plan).toHaveTextContent("Live now");
    expect(plan).toHaveTextContent("In testing");
    expect(plan).toHaveTextContent(/Coming next\s*Physics, Chemistry and Biology/);
  });

  it("leaves out the removed parts and every unverified research claim", () => {
    render(<BrownieLanding />);
    const text = document.body.textContent ?? "";
    for (const gone of ["48%", "17%", "39 trials", "Kalyuga", "Bastani", "PNAS", "BMC Medical Education", "Mayer"]) expect(text).not.toContain(gone);
    expect(screen.queryByRole("link", { name: "Sources" })).toBeNull();
    for (const id of ["audience-words", "story-timeline", "demo-chat", "how-it-works", "trust", "coming-soon", "hero-check", "learning-map"]) {
      expect(screen.queryByTestId(id), id).toBeNull();
    }
    expect(screen.queryByText("Choose video")).toBeNull();
  });

  it("keeps the legal links and the independence line in the footer", () => {
    render(<BrownieLanding />);
    const footer = within(screen.getByTestId("footer-legal"));
    for (const link of legalLinks) expect(footer.getByRole("link", { name: link.label })).toHaveAttribute("href", link.href);
    expect(screen.getByTestId("footer-independence")).toHaveTextContent("independent");
  });
});

describe("the landing styles and fonts", () => {
  const css = read("app/brownie/Landing.module.css");

  it("uses the serif for big titles only, and sizes text with tokens, never px", () => {
    expect(css).toMatch(/var\(--ff-serif\)/);
    expect(css).not.toMatch(/font-size:\s*[\d.]+px/);
    expect(css).not.toMatch(/Kalam|--ff-hand/);
  });

  it("no handwriting font is left anywhere in the app styles or font files", () => {
    for (const file of ["app/tokens.css", "app/globals.css", "app/fonts-latin.css", "app/fonts.ts"]) expect(read(file), file).not.toMatch(/Kalam|kalam|--ff-hand/);
  });

  it("the old landing modules are gone", () => {
    for (const file of ["BrownieLanding.module.css", "LandingExtras.module.css", "HeroVisual.module.css"]) {
      expect(() => read(`app/brownie/${file}`)).toThrow();
    }
  });
});

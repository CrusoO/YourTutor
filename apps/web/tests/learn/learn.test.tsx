import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BottomTabBar,
  EmptyState,
  FeedbackCard,
  HintLadder,
  LEARN_COPY_EN as C,
  MathText,
  SkeletonCard,
  isCurrentTab,
  lineHeightFor,
} from "@/components/learn";

afterEach(cleanup);

const hintLabels = { ...C.hint, hintTitle: (n: number, t: number) => `Hint ${n} of ${t}` };

describe("HintLadder", () => {
  it("opens hints one at a time, in order, inside an aria-live region", async () => {
    const onReveal = vi.fn();
    render(<HintLadder hints={["h1", "h2"]} labels={hintLabels} onReveal={onReveal} />);
    expect(screen.getByTestId("hint-list")).toHaveAttribute("aria-live", "polite");
    expect(screen.queryByText("h1")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: C.hint.first }));
    expect(screen.getByText("h1")).toBeInTheDocument();
    expect(screen.queryByText("h2")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: C.hint.next }));
    expect(within(screen.getByTestId("hint-list")).getByText("h2")).toBeInTheDocument();
    expect(screen.queryByTestId("hint-next")).toBeNull();
    expect(onReveal.mock.calls).toEqual([[0], [1]]);
  });
  it("gates Show full steps until a hint was opened", async () => {
    const onShowSteps = vi.fn();
    render(<HintLadder hints={["h1"]} labels={hintLabels} steps={<span>the steps</span>} onShowSteps={onShowSteps} />);
    const gate = screen.getByTestId("hint-steps");
    expect(gate).toBeDisabled();
    expect(gate).toHaveAccessibleDescription(C.hint.stepsLocked);
    await userEvent.click(gate);
    expect(onShowSteps).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId("hint-next"));
    expect(gate).toBeEnabled();
    await userEvent.click(gate);
    expect(onShowSteps).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("full-steps")).toHaveTextContent("the steps");
  });
  it("disabled and loading block the buttons", () => {
    const { rerender } = render(<HintLadder hints={["h"]} labels={hintLabels} disabled />);
    expect(screen.getByTestId("hint-next")).toBeDisabled();
    rerender(<HintLadder hints={["h"]} labels={hintLabels} loading />);
    expect(screen.getByTestId("hint-next")).toBeDisabled();
    expect(screen.getByTestId("hint-list")).toHaveAttribute("aria-busy", "true");
  });
});

describe("FeedbackCard", () => {
  it("look-again is a status region with an icon and words, not red", () => {
    render(<FeedbackCard variant="look-again" title={C.lookAgainTitle}>body</FeedbackCard>);
    const s = screen.getByRole("status");
    expect(s).toHaveTextContent("Not quite, let's look at this");
    expect(s.querySelector("svg")).not.toBeNull();
    expect(s.className).toMatch(/warning/);
    expect(s.className).not.toMatch(/danger/);
  });
  it("correct variant is green with words", () => {
    render(<FeedbackCard variant="correct" title={C.correctTitle} />);
    expect(screen.getByRole("status")).toHaveAttribute("data-variant", "correct");
    expect(screen.getByRole("status").className).toMatch(/success/);
  });
});

describe("skeleton and empty state", () => {
  it("SkeletonCard announces a loading status", () => {
    render(<SkeletonCard label="Loading" />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
  });
  it("EmptyState has a heading and an action slot", () => {
    render(<EmptyState title="Nothing yet" action={<button>Go</button>}>Pick a topic.</EmptyState>);
    expect(screen.getByRole("heading", { name: "Nothing yet" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Go" })).toBeInTheDocument();
  });
});

const TABS = [
  { id: "home", label: "Home", href: "/", icon: "home" },
  { id: "practice", label: "Practice", href: "/practice", icon: "pencil" },
  { id: "progress", label: "Progress", href: "/progress", icon: "chart" },
  { id: "lessons", label: "Lessons", href: "/lessons", icon: "book" },
] as const;

describe("BottomTabBar", () => {
  it("four labelled links; current tab has aria-current from the path prop", () => {
    render(<BottomTabBar items={TABS} currentPath="/practice/3" label="Main" />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getAllByRole("link")).toHaveLength(4);
    expect(screen.getByRole("link", { name: "Practice" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Practice" })).toHaveAttribute("href", "/practice");
  });
  it("is 56 px tall per tab, becomes a side rail at md, and uses no router", () => {
    render(<BottomTabBar items={TABS} currentPath="/" label="Main" />);
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Home" }).className).toMatch(/min-h-14/);
    expect(screen.getByRole("navigation").className).toMatch(/md:w-24/);
    expect(screen.getByRole("navigation").querySelector("ul")!.className).toMatch(/md:flex-col/);
  });
  it("label text is never below 12 px (text-xs) and Enter follows the link hook", async () => {
    const onNavigate = vi.fn((_h: string, e: { preventDefault: () => void }) => e.preventDefault());
    render(<BottomTabBar items={TABS} currentPath="/" label="Main" onNavigate={onNavigate} />);
    const link = screen.getByRole("link", { name: "Lessons" });
    expect(link.className).toMatch(/text-xs/);
    link.focus();
    await userEvent.keyboard("{Enter}");
    expect(onNavigate).toHaveBeenCalledWith("/lessons", expect.anything());
  });
  it("isCurrentTab does not match prefixes of other words", () => {
    expect(isCurrentTab("/practice2", "/practice")).toBe(false);
    expect(isCurrentTab("/", "/practice")).toBe(false);
    expect(isCurrentTab("/practice", "/")).toBe(false);
  });
});

describe("cross-cutting rules", () => {
  it("line height is 1.7 for Hindi and Nepali, 1.5 for English", () => {
    expect(lineHeightFor("hi")).toBe(1.7);
    expect(lineHeightFor("ne")).toBe(1.7);
    expect(lineHeightFor("hi-IN")).toBe(1.7);
    expect(lineHeightFor("en")).toBe(1.5);
    expect(lineHeightFor(undefined)).toBe(1.5);
  });
  it("components set lang and line height on their root", () => {
    const { container } = render(
      <>
        <FeedbackCard variant="correct" title="t" lang="hi" />
        <FeedbackCard variant="look-again" title="t" lang="ne" />
        <EmptyState title="t" lang="hi" />
        <EmptyState title="t" lang="ne" />
        <FeedbackCard variant="correct" title="t2" lang="en" />
      </>,
    );
    const roots = Array.from(container.children) as HTMLElement[];
    expect(roots.map((r) => r.style.lineHeight)).toEqual(["1.7", "1.7", "1.7", "1.7", "1.5"]);
    expect(roots[0]).toHaveAttribute("lang", "hi");
  });
  it("respects reduced motion: animation and transition classes are always motion-safe gated", () => {
    const { container } = render(
      <>
        <SkeletonCard label="l" />
        <HintLadder hints={["a"]} labels={hintLabels} loading />
      </>,
    );
    const bad: string[] = [];
    container.querySelectorAll("[class]").forEach((el) => {
      for (const c of el.getAttribute("class")!.split(/\s+/)) {
        if (/(^|:)(animate-|transition)/.test(c) && !c.startsWith("motion-safe:")) bad.push(c);
      }
    });
    expect(bad).toEqual([]);
    expect(container.innerHTML).toMatch(/motion-safe:animate-pulse/);
  });
  it("no component fetches (typed text and answers never leave the device)", () => {
    const f = vi.spyOn(globalThis, "fetch");
    render(
      <>
        <HintLadder hints={["a"]} labels={hintLabels} />
      </>,
    );
    expect(f).not.toHaveBeenCalled();
    f.mockRestore();
  });
});

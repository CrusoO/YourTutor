import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let pathname = "/today";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import AppFrame from "../../components/AppFrame";
import { BottomTabBar } from "../../components/learn/BottomTabBar";

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.name = "";
});
afterEach(cleanup);

const ITEMS = [
  { id: "ask", label: "Ask", href: "/ask", icon: "chat" },
  { id: "learn", label: "Learn", href: "/subjects", icon: "book", locked: true },
  { id: "practice", label: "Practice", href: "/today", icon: "pencil", locked: true },
  { id: "progress", label: "Progress", href: "/chapters", icon: "chart" },
] as const;

describe("BottomTabBar, phone variant (the one navigation pattern)", () => {
  it("sits at the bottom, and is hidden from 960 px where the top bar or rail takes over", () => {
    render(<BottomTabBar items={ITEMS} currentPath="/ask" label="Main" variant="phone" testId="the-nav" />);
    const nav = screen.getByTestId("the-nav");
    expect(nav.className).toMatch(/fixed/);
    expect(nav.className).toMatch(/min-\[960px\]:hidden/);
    expect(nav.className).not.toMatch(/md:w-24/); // not the side rail
  });

  it("shows a locked item as a disabled button with a reason, never as a link", () => {
    render(<BottomTabBar items={ITEMS} currentPath="/ask" label="Main" variant="phone" lockedTitle="Sign in to use this" />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual(["Ask", "Progress"]);
    const learn = within(nav).getByRole("button", { name: "Learn" });
    expect(learn).toBeDisabled();
    expect(learn).toHaveAttribute("title", "Sign in to use this");
    expect(within(nav).getByRole("button", { name: "Practice" })).toBeDisabled();
  });

  it("the default variant is unchanged: a rail from md", () => {
    render(<BottomTabBar items={[ITEMS[0]]} currentPath="/ask" label="Main" />);
    expect(screen.getByRole("navigation").className).toMatch(/md:w-24/);
  });
});

describe("the app frame navigation", () => {
  const nav = () => screen.getByRole("navigation", { name: "Main" });
  const places = () => within(within(nav()).getByRole("list")).getAllByRole("listitem");

  it("shows four places on Learn, Practice and Progress, with the current one marked", () => {
    window.localStorage.setItem("yt_token", "t");
    for (const [path, current] of [["/subjects", "Learn"], ["/today", "Practice"], ["/chapters", "Progress"], ["/chapters/some-id", "Progress"]] as const) {
      pathname = path;
      const { unmount } = render(<AppFrame>page</AppFrame>);
      expect(places().map((li) => li.textContent)).toEqual(["Ask", "Learn", "Practice", "Progress"]);
      expect(within(nav()).getByRole("link", { current: "page" })).toHaveTextContent(current);
      unmount();
    }
  });

  it("before sign-in, Learn, Practice and Progress are locked", () => {
    pathname = "/subjects";
    render(<AppFrame>page</AppFrame>);
    expect(within(nav()).getAllByRole("button").map((b) => b.textContent)).toEqual(["Learn", "Practice", "Progress"]);
    for (const b of within(nav()).getAllByRole("button")) expect(b).toBeDisabled();
  });

  it("is the one navigation on every classic page, with the logo going to Ask", () => {
    for (const path of ["/privacy", "/terms", "/join", "/offline", "/settings/agreements"]) {
      pathname = path;
      const { unmount } = render(<AppFrame>page</AppFrame>);
      expect(nav()).toBeInTheDocument();
      expect(screen.getByTestId("back-to-ask")).toHaveAttribute("href", "/ask");
      expect(document.querySelector(".st-bar")).toBeNull(); // the old top bar is gone
      unmount();
    }
  });

  it("has no navigation inside a practice session, a checkpoint, the setup flow or staff sign-in", () => {
    for (const path of ["/session/abc", "/checkpoints/xyz", "/start", "/start/child", "/staff/login"]) {
      pathname = path;
      const { unmount } = render(<AppFrame>page</AppFrame>);
      expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
      unmount();
    }
  });

  it("leaves the bare screens alone", () => {
    pathname = "/login";
    render(<AppFrame>page</AppFrame>);
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});

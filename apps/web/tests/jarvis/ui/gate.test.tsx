import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("next/navigation", () => ({ notFound: () => notFound(), usePathname: () => "/brownie-chat", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
vi.mock("@/components/jarvis/JarvisClient", () => ({ default: () => <p>jarvis client</p> }));
vi.mock("@/components/chat/ChatProvider", () => ({
  useChatApi: () => ({
    identity: null,
    role: "visitor",
    copy: new Proxy({}, { get: (_t, k) => String(k) }),
    dispatch: vi.fn(),
    signOut: vi.fn(),
    openWorkspace: vi.fn(),
    startMode: vi.fn(),
    tryOneQuestion: vi.fn(),
    busy: false,
    identityReady: true,
    ctx: {},
    contextError: null,
  }),
}));

import AskPage from "@/app/ask/page";
import { HomeCards } from "@/components/chat/HomeCards";
import { IconSidebar } from "@/components/chat/IconSidebar";

beforeEach(() => {
  notFound.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("master switch", () => {
  it("returns not found and shows no entry point when off", () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "false");
    expect(() => AskPage()).toThrow("NEXT_NOT_FOUND");
    render(<IconSidebar />);
    expect(screen.queryByTestId("nav-guided-tutor")).toBeNull();
    cleanup();
    render(<HomeCards />);
    expect(screen.queryByTestId("card-guided-tutor")).toBeNull();
  });

  it("serves the page and shows one entry link in each place when on", () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
    expect(() => AskPage()).not.toThrow();
    expect(notFound).not.toHaveBeenCalled();
    render(<IconSidebar />);
    expect(screen.getByTestId("nav-guided-tutor")).toHaveAttribute("href", "/ask");
    cleanup();
    render(<HomeCards />);
    expect(screen.getByTestId("card-guided-tutor")).toHaveAttribute("href", "/ask");
  });
});

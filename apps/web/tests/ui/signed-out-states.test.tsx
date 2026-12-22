import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AgreementSettingsPage from "../../app/settings/agreements/page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/settings/agreements" }));

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
});
afterEach(cleanup);

describe("signed-out settings", () => {
  it("shows the shared empty state: one sentence and one filled Sign in button, under the draft banner and a serif title", () => {
    render(<AgreementSettingsPage />);
    expect(screen.getByTestId("draft-banner")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    const panel = screen.getByRole("region", { name: "Please sign in first." });
    expect(within(panel).getByRole("heading", { name: "Please sign in first." })).toBeInTheDocument();
    const link = within(panel).getByRole("link", { name: "Sign in" });
    expect(link).toHaveAttribute("href", "/staff/login");
    expect(link.className).toMatch(/min-h-\[44px\]/);
    expect(link.className).toMatch(/bg-accent/);
  });
});

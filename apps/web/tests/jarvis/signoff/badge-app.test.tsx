import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import SignoffBadge from "@/components/jarvis/SignoffBadge";
import { defaultDeps } from "@/components/jarvis/defaultDeps";
import { fakeAsk } from "@/lib/jarvis/askFake";
import { fakeDraw } from "@/lib/jarvis/drawFake";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

// a teacher has signed the CURRENT words of the unit, so the badge may show for a linear equation
vi.mock("@/lib/jarvis/signoff/manifest.json", async () => {
  const { fingerprint, stampOf, unitLines } = await import("@/lib/jarvis/signoff/unit");
  const hex = await fingerprint(unitLines());
  return { default: { "linear-equations": { stamp: stampOf(hex!), reviewer: "A. Teacher", role: "Maths teacher, Class 10", signed_on: "2026-12-21" } } };
});

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
});
afterEach(cleanup);

async function open(text: string) {
  const user = userEvent.setup();
  render(<JarvisApp deps={{ ...defaultDeps(), ask: fakeAsk(), draw: fakeDraw() }} />);
  await user.type(await screen.findByLabelText(/type your problem/i), `${text}{Enter}`);
  await user.click(await screen.findByRole("button", { name: "Yes, that is right" }));
  await screen.findByLabelText(/your answer/i, {}, { timeout: 8000 });
}

describe("the Reviewed by a teacher label", () => {
  it("shows on a linear equation lesson while the sign-off applies, with the date and the English-only note", async () => {
    await open("Solve 3x + 5 = 26");
    const badge = await screen.findByTestId("jv-signoff");
    expect(badge).toHaveTextContent("Reviewed by a teacher");
    expect(badge).toHaveTextContent("English wording, reviewed on 2026-12-21.");
  });

  it("does not show on a quadratic, which no teacher reviewed", async () => {
    await open("Solve x^2 - 5x + 6 = 0");
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByTestId("jv-signoff")).toBeNull();
  });
});

describe("the badge itself", () => {
  it("shows nothing when verification says there is no sign-off, or it fails", async () => {
    const none = render(<SignoffBadge unit="x" verify={async () => null} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(none.queryByTestId("jv-signoff")).toBeNull();
    none.unmount();
    const bad = render(<SignoffBadge unit="x" verify={async () => Promise.reject(new Error("no crypto"))} />);
    await new Promise((r) => setTimeout(r, 20));
    await waitFor(() => expect(bad.queryByTestId("jv-signoff")).toBeNull());
  });
});

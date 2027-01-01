import { cleanup, configure, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import { screenFromRules } from "@/lib/jarvis/ui/screen";
import type { FinderRules } from "@/lib/chat/finder";
import { fakeDeps } from "./fixtures";

vi.mock("@/lib/jarvis/copy", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/lib/jarvis/copy")>();
  const { TEST_COPY } = await import("./fixtures");
  return { ...o, copy: (say: import("@/lib/jarvis/types").Say) => o.copy(say, { ...o.copyTables(), ...TEST_COPY }) };
});
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

configure({ asyncUtilTimeout: 4000 });
vi.setConfig({ testTimeout: 20000 });

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
});
afterEach(cleanup);

const rules: FinderRules = {
  max_chars: 600,
  pii: { phone: "\\d{10}", email: "\\S+@\\S+", url: "https?://\\S+" },
  distress_terms: [],
  distress_lexicon: { patterns: ["i want to die", "my uncle touches me"], squashed: [] },
  abuse_lexicon: { patterns: ["my uncle touches me"], squashed: [] },
  blocked_patterns: [],
  blocked_terms: [],
};

async function send(text: string, signalDistress: (c: "abuse" | "other") => void) {
  const user = userEvent.setup();
  render(<JarvisApp deps={fakeDeps({ loadScreen: async () => screenFromRules(rules), signalDistress })} />);
  await user.type(await screen.findByLabelText(/type your problem|your answer/i), `${text}{Enter}`);
}

describe("a worrying message on the Ask page", () => {
  it("sends one bare signal, with no words in it", async () => {
    const seen: unknown[][] = [];
    await send("i want to die", (...a) => seen.push(a));
    await waitFor(() => expect(seen).toEqual([["other"]]));
  });

  it("says abuse when the phrase is an abuse disclosure", async () => {
    const seen: unknown[][] = [];
    await send("my uncle touches me", (...a) => seen.push(a));
    await waitFor(() => expect(seen).toEqual([["abuse"]]));
  });

  it("sends nothing for an ordinary question", async () => {
    const seen: unknown[][] = [];
    await send("what is a lens", (...a) => seen.push(a));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toBeInTheDocument());
    expect(seen).toEqual([]);
  });
});

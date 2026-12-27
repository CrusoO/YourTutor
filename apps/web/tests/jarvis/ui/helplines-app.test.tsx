import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import { defaultDeps } from "@/components/jarvis/defaultDeps";
import type { ConverseFn } from "@/lib/jarvis/converse";
import { fakeAsk } from "@/lib/jarvis/askFake";
import { fakeDraw } from "@/lib/jarvis/drawFake";
import { fakeDeps, s } from "./fixtures";

vi.mock("@/lib/jarvis/copy", async (importOriginal) => {
  const o = await importOriginal<typeof import("@/lib/jarvis/copy")>();
  const { TEST_COPY } = await import("./fixtures");
  return { ...o, copy: (say: import("@/lib/jarvis/types").Say) => o.copy(say, { ...o.copyTables(), ...TEST_COPY }) };
});
vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

const concept = { kind: "concept" as const, reason: "no_family", say: s("t.hello") };
const line = { id: "mh1", kind: "mental_health", name: "Test Line", number: "00000", hours: "24x7", verified: true };
const WORDS = "You are not alone. Please call one of the helplines below.";

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_JARVIS_MODEL", "true");
});
afterEach(cleanup);

async function shown(words: string) {
  const lines = await screen.findByTestId("helplines");
  expect(lines).toHaveTextContent("Test Line");
  expect(lines).toHaveTextContent("00000");
  expect(screen.getByTestId("jv-thread")).toHaveTextContent(words);
}

describe("a distress reply on the ask, converse and draw doors shows the server's helplines", () => {
  for (const [name, body] of [["distress", { kind: "distress", message: WORDS, helplines: [line] }], ["paused", { kind: "distress", risk: "paused", message: WORDS, helplines: [line] }]] as const) {
    it(`Ask Brownie (${name})`, async () => {
      const user = userEvent.setup();
      const ask = fakeAsk({ ok: false, reason: "said", message: WORDS, helplines: [line] });
      render(<JarvisApp deps={{ ...defaultDeps(), answer: undefined, route: () => concept, ask, draw: fakeDraw() }} />);
      await user.type(await screen.findByLabelText(/type your problem/i), "why is the sky blue{Enter}");
      await user.click(await screen.findByRole("button", { name: "Ask Brownie" }));
      await shown(WORDS);
    });
    it(`Draw it for me (${name})`, async () => {
      const user = userEvent.setup();
      render(<JarvisApp deps={{ ...defaultDeps(), answer: undefined, route: () => concept, ask: fakeAsk(), draw: fakeDraw(body) }} />);
      await user.type(await screen.findByLabelText(/type your problem/i), "why is the sky blue{Enter}");
      await user.click(await screen.findByRole("button", { name: "Draw it for me" }));
      await shown(WORDS);
    });
    it(`a live conversation turn (${name})`, async () => {
      window.localStorage.setItem("yt_jarvis_converse", "1");
      vi.stubEnv("NEXT_PUBLIC_JARVIS_CONVERSE", "true");
      const converse = vi.fn<ConverseFn>(async () => ({ ok: false, reason: "said", message: WORDS, helplines: [line] }));
      const user = userEvent.setup();
      render(<JarvisApp deps={fakeDeps({ route: () => concept, converse })} />);
      await user.type(await screen.findByLabelText(/type your problem/i), "explain me about rockets{Enter}");
      await waitFor(() => expect(converse).toHaveBeenCalledTimes(1));
      await shown(WORDS);
    });
  }
  it("no helpline block when the server sent none", async () => {
    const user = userEvent.setup();
    render(<JarvisApp deps={{ ...defaultDeps(), answer: undefined, route: () => concept, ask: fakeAsk(), draw: fakeDraw({ kind: "distress", message: WORDS }) }} />);
    await user.type(await screen.findByLabelText(/type your problem/i), "why is the sky blue{Enter}");
    await user.click(await screen.findByRole("button", { name: "Draw it for me" }));
    await waitFor(() => expect(screen.getByTestId("jv-thread")).toHaveTextContent(WORDS));
    expect(screen.queryByTestId("helplines")).toBeNull();
  });
});


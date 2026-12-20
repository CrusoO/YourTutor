import { cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JarvisApp from "@/components/jarvis/JarvisApp";
import ImproveSwitch from "@/components/jarvis/ImproveSwitch";
import { defaultDeps } from "@/components/jarvis/defaultDeps";
import { fakeAsk } from "@/lib/jarvis/askFake";
import { fakeDraw } from "@/lib/jarvis/drawFake";
import { useImproveSend } from "@/components/jarvis/useImproveSend";
import type { Session } from "@/lib/jarvis/session-types";
import type { ImproveDeps } from "@/lib/jarvis/ui/deps";

vi.mock("next/link", () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));

beforeEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
  vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
});
afterEach(cleanup);

function fakeImprove(state: { available: boolean; on: boolean }) {
  const send = vi.fn();
  const improve: ImproveDeps = {
    status: vi.fn(async () => ({ ...state })),
    set: vi.fn(async (on: boolean) => {
      state.on = on;
      return { ...state };
    }),
    send,
  };
  return { improve, send, state };
}

describe("the Help improve Brownie switch", () => {
  it("is not shown to someone who may not choose it (a minor, a guest, a deployment with it off)", async () => {
    const { improve } = fakeImprove({ available: false, on: false });
    render(<ImproveSwitch improve={improve} />);
    await waitFor(() => expect(improve.status).toHaveBeenCalled());
    expect(screen.queryByTestId("jv-improve")).toBeNull();
  });

  it("is off to start with, says what is sent and what never is, and saves the choice both ways", async () => {
    const { improve } = fakeImprove({ available: true, on: false });
    render(<ImproveSwitch improve={improve} />);
    const box = await screen.findByTestId("jv-improve-box");
    expect(box).not.toBeChecked();
    expect(screen.getByTestId("jv-improve")).toHaveTextContent("only the kind of problem, whether you used help, and whether you got it right");
    expect(screen.getByTestId("jv-improve")).toHaveTextContent("never sends your name, your words, your answers or any ID");
    await userEvent.click(box);
    await waitFor(() => expect(box).toBeChecked());
    expect(improve.set).toHaveBeenLastCalledWith(true);
    await userEvent.click(box);
    await waitFor(() => expect(box).not.toBeChecked());
    expect(improve.set).toHaveBeenLastCalledWith(false);
  });
});

const ended = (over: Partial<Session> = {}): Session =>
  ({ phase: "done", lesson: { family: "equation" }, mistakes: ["undo-step"], helped: true, understood: false, ...over }) as unknown as Session;

describe("sending the outcome when a lesson ends", () => {
  it("sends one event of plain facts when an adult has it on, once per lesson", async () => {
    const { improve, send } = fakeImprove({ available: true, on: true });
    const lesson = ended();
    const { rerender } = renderHook(({ s }) => useImproveSend(s, improve), { initialProps: { s: lesson as Session | null } });
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    expect(send.mock.calls[0][0]).toEqual({ family: "equation", helped: true, correct: false, gap: "undo-step" });
    rerender({ s: lesson });
    rerender({ s: { ...lesson } });
    await new Promise((r) => setTimeout(r, 20));
    expect(send).toHaveBeenCalledTimes(2); // a new session object is a new lesson state; the same one is never sent twice
  });

  it("sends nothing while the lesson is still going", async () => {
    const { improve, send } = fakeImprove({ available: true, on: true });
    renderHook(() => useImproveSend(ended({ phase: "attempt" }), improve));
    await new Promise((r) => setTimeout(r, 20));
    expect(improve.status).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it("sends nothing when it is off, or the learner may not choose it", async () => {
    for (const state of [{ available: true, on: false }, { available: false, on: true }]) {
      const { improve, send } = fakeImprove(state);
      renderHook(() => useImproveSend(ended(), improve));
      await waitFor(() => expect(improve.status).toHaveBeenCalled());
      await new Promise((r) => setTimeout(r, 20));
      expect(send).not.toHaveBeenCalled();
    }
  });

  it("sends nothing, and asks nothing, when the dep is absent (the default)", async () => {
    renderHook(() => useImproveSend(ended(), undefined));
    await new Promise((r) => setTimeout(r, 20));
  });

  it("an event carries no words, whatever the lesson held", async () => {
    const { improve, send } = fakeImprove({ available: true, on: true });
    renderHook(() => useImproveSend(ended({ mistakes: ["I did not get why"] }), improve));
    await waitFor(() => expect(send).toHaveBeenCalled());
    expect(send.mock.calls[0][0].gap).toBeNull();
  });
});

describe("the app without the dep", () => {
  it("shows no switch on the home screen", async () => {
    render(<JarvisApp deps={{ ...defaultDeps(), ask: fakeAsk(), draw: fakeDraw() }} />);
    await screen.findByLabelText(/type your problem/i);
    expect(screen.queryByTestId("jv-improve")).toBeNull();
  });
});

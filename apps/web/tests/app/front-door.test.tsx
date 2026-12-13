import { afterEach, describe, expect, it, vi } from "vitest";

// A redirect in a server component throws; the test reads where it was going.
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT:${to}`);
  },
}));
vi.mock("@/components/chat/ChatApp", () => ({ default: () => null }));
vi.mock("@/app/brownie/Landing", () => ({ default: () => null }));

afterEach(() => vi.unstubAllEnvs());

const where = async (run: () => unknown | Promise<unknown>) => {
  try {
    await run();
    return "stays";
  } catch (e) {
    return String((e as Error).message).replace("REDIRECT:", "");
  }
};

describe("one front door: /ask", () => {
  it("keeps the story page at / whether the tutor is on or off; its buttons lead to the tutor", async () => {
    for (const on of ["true", "false"]) {
      vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", on);
      const { default: Home } = await import("@/app/page");
      expect(await where(() => Home())).toBe("stays");
    }
  });

  it("sends /brownie-chat to /ask, keeping a shared question", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
    const { default: Chat } = await import("@/app/brownie-chat/page");
    expect(await where(() => Chat({ searchParams: Promise.resolve({}) }))).toBe("/ask");
    expect(await where(() => Chat({ searchParams: Promise.resolve({ topic: "why is the sky blue" }) }))).toBe("/ask?topic=why%20is%20the%20sky%20blue");
  });

  it("leaves a shared group lesson (?group=CODE) on the old chat, because only it can open one", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "true");
    const { default: Chat } = await import("@/app/brownie-chat/page");
    expect(await where(() => Chat({ searchParams: Promise.resolve({ group: "ABCDEF12" }) }))).toBe("stays");
  });

  it("does not redirect /brownie-chat when the tutor is off", async () => {
    vi.stubEnv("NEXT_PUBLIC_JARVIS_ENABLED", "false");
    const { default: Chat } = await import("@/app/brownie-chat/page");
    expect(await where(() => Chat({ searchParams: Promise.resolve({ topic: "x y" }) }))).toBe("stays");
  });
});

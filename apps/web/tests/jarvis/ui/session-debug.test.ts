import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  hasStudentToken: vi.fn(() => false),
  getContextOptions: vi.fn(),
  guestStart: vi.fn(async () => ({ token: "t", student_id: "s" })),
  authFetch: vi.fn(async () => new Response(null, { status: 204 })),
}));
vi.mock("@/lib/api", () => api);

import { ensureSession, pickGuestContext } from "@/lib/jarvis/ui/session";
import { resetVoiceDebug, vlog } from "@/lib/jarvis/ui/voice-debug";

const CTX = {
  curricula: [
    { id: "sample_board", grades: [{ grade: 9, subjects: [{ id: "math", books: [] }] }] },
    {
      id: "cbse",
      grades: [
        { grade: 10, subjects: [{ id: "maths", books: [] }, { id: "physics", books: [] }] },
        { grade: 12, subjects: [{ id: "maths", books: [] }] },
      ],
    },
  ],
};

describe("pickGuestContext", () => {
  it("prefers the default board and class 10", () => {
    expect(pickGuestContext(CTX)).toEqual({ curriculum_id: "cbse", grade: 10, subject: "maths" });
  });
  it("falls back to the first board, class and subject that has lessons", () => {
    expect(pickGuestContext({ curricula: [{ id: "x", grades: [{ grade: 7, subjects: [] }, { grade: 8, subjects: [{ id: "sci", books: [] }] }] }] })).toEqual({ curriculum_id: "x", grade: 8, subject: "sci" });
  });
  it("is null when nothing is on offer", () => {
    expect(pickGuestContext({ curricula: [] })).toBeNull();
    expect(pickGuestContext({ curricula: [{ id: "x", grades: [{ grade: 7, subjects: [] }] }] })).toBeNull();
  });
});

describe("ensureSession", () => {
  beforeEach(() => {
    api.hasStudentToken.mockReturnValue(false);
    api.getContextOptions.mockResolvedValue(CTX);
    api.guestStart.mockClear();
  });
  it("does nothing when a session already exists", async () => {
    api.hasStudentToken.mockReturnValue(true);
    expect(await ensureSession()).toBe(true);
    expect(api.guestStart).not.toHaveBeenCalled();
  });
  it("starts one guest session for calls made at the same time", async () => {
    const [a, b] = await Promise.all([ensureSession(), ensureSession()]);
    expect(a && b).toBe(true);
    expect(api.guestStart).toHaveBeenCalledTimes(1);
    expect(api.guestStart).toHaveBeenCalledWith(expect.objectContaining({ curriculum_id: "cbse", grade: 10, subject: "maths" }));
  });
  it("is false, not an error, when it cannot start", async () => {
    api.getContextOptions.mockRejectedValue(new Error("down"));
    expect(await ensureSession()).toBe(false);
  });
});

describe("the voice diagnostics log", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetVoiceDebug();
    api.authFetch.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });
  it("does nothing unless the build switched it on", async () => {
    vlog("audio-play-rejected", "NotAllowedError");
    await vi.advanceTimersByTimeAsync(2000);
    expect(api.authFetch).not.toHaveBeenCalled();
  });
  it("sends events in one batch with technical details only", async () => {
    vi.stubEnv("NEXT_PUBLIC_VOICE_DEBUG", "1");
    vlog("audio-play-rejected", "NotAllowedError");
    vlog("voice-http", "401 reason=-");
    await vi.advanceTimersByTimeAsync(2000);
    expect(api.authFetch).toHaveBeenCalledTimes(1);
    const [path, init] = api.authFetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe("/voice/debug");
    const body = JSON.parse(init.body as string);
    expect(body.events.map((e: { kind: string }) => e.kind)).toEqual(["audio-play-rejected", "voice-http"]);
  });
  it("stops sending once the API says the log is off", async () => {
    vi.stubEnv("NEXT_PUBLIC_VOICE_DEBUG", "1");
    api.authFetch.mockResolvedValueOnce(new Response(null, { status: 404 }));
    vlog("a");
    await vi.advanceTimersByTimeAsync(2000);
    vlog("b");
    await vi.advanceTimersByTimeAsync(2000);
    expect(api.authFetch).toHaveBeenCalledTimes(1);
  });
});

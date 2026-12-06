import { beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  hasStudentToken: vi.fn(() => true),
  clearStudent: vi.fn(),
  getContextOptions: vi.fn(async () => ({ curricula: [{ id: "cbse", grades: [{ grade: 10, subjects: [{ id: "maths", books: [] }] }] }] })),
  guestStart: vi.fn(async () => ({ token: "t", student_id: "s" })),
  authFetch: vi.fn(),
}));
vi.mock("@/lib/api", () => api);

import { guestFetch } from "@/lib/jarvis/ui/session";

beforeEach(() => {
  vi.clearAllMocks();
  api.hasStudentToken.mockReturnValue(true);
});

describe("guestFetch: a visitor who is not signed in never sees a 401 for a stale session", () => {
  it("sends the request once when the session is good", async () => {
    api.authFetch.mockResolvedValueOnce(new Response("ok", { status: 200 }));
    const res = await guestFetch("/voice/speak", { method: "POST", body: "{}" });
    expect(res.status).toBe(200);
    expect(api.authFetch).toHaveBeenCalledTimes(1);
    expect(api.guestStart).not.toHaveBeenCalled();
  });

  it("on a 401 it forgets the old token, starts a fresh guest session and sends the request again", async () => {
    api.authFetch.mockResolvedValueOnce(new Response(null, { status: 401 })).mockResolvedValueOnce(new Response("ok", { status: 200 }));
    api.hasStudentToken.mockReturnValueOnce(true).mockReturnValue(false); // a token is there at first, gone after it is cleared
    const res = await guestFetch("/voice/speak", { method: "POST", body: '{"text":"hi"}' });
    expect(res.status).toBe(200);
    expect(api.clearStudent).toHaveBeenCalledTimes(1);
    expect(api.guestStart).toHaveBeenCalledTimes(1);
    expect(api.authFetch).toHaveBeenCalledTimes(2);
    expect((api.authFetch.mock.calls[1] as unknown[])[1]).toMatchObject({ body: '{"text":"hi"}' }); // the same request, resent
  });

  it("gives up after one retry, and when no guest can be started the 401 is returned unchanged", async () => {
    api.authFetch.mockResolvedValue(new Response(null, { status: 401 }));
    api.hasStudentToken.mockReturnValueOnce(true).mockReturnValue(false);
    api.guestStart.mockRejectedValueOnce(new Error("down"));
    const res = await guestFetch("/explain/converse", { method: "POST" });
    expect(res.status).toBe(401);
    expect(api.authFetch).toHaveBeenCalledTimes(1);
  });
});

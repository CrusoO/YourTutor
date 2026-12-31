import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  staffToken: () => "t",
  familyExport: vi.fn(),
  guardianView: vi.fn(),
  getContextOptions: vi.fn().mockResolvedValue({ languages: [] }),
  safetyNotices: vi.fn(),
  acknowledgeSafetyFlag: vi.fn(),
}));

import GuardianPage from "@/app/guardian/page";
import SafetyNotices from "@/components/staff/SafetyNotices";
import * as api from "@/lib/api";

const notice = (id: string, name: string, flags = [`${id}-f1`], paused = true) => ({
  student_id: id,
  student_name: name,
  flag_ids: flags,
  last_at: "2027-01-01T09:30:00+00:00",
  paused,
});
const helplines = [
  { id: "h1", kind: "mental_health", name: "Tele-MANAS", number: "14416", hours: null, verified: true },
];

beforeEach(() => {
  vi.mocked(api.acknowledgeSafetyFlag).mockResolvedValue({});
  vi.mocked(api.safetyNotices).mockResolvedValue({ notices: [notice("a", "Asha"), notice("b", "Bina")], helplines });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("safety notice on the guardian page", () => {
  it("shows a card for every child with a helpline, even while the progress view never loads", async () => {
    vi.mocked(api.familyExport).mockResolvedValue({ students: [{ id: "a", display_name: "Asha" }] });
    vi.mocked(api.guardianView).mockReturnValue(new Promise(() => {}));
    render(<GuardianPage />);
    expect(await screen.findByRole("heading", { name: "Please check on Asha" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Please check on Bina" })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /14416/ })[0]).toHaveAttribute("href", "tel:14416");
  });

  it("acknowledges every flag of that child and leaves the other child's card", async () => {
    vi.mocked(api.safetyNotices).mockResolvedValue({
      notices: [notice("a", "Asha", ["f1", "f2"]), notice("b", "Bina")],
      helplines,
    });
    render(<SafetyNotices />);
    await userEvent.click(await screen.findByRole("button", { name: "I have checked on Asha" }));
    await waitFor(() => expect(screen.queryByRole("heading", { name: /Asha/ })).toBeNull());
    expect(vi.mocked(api.acknowledgeSafetyFlag).mock.calls).toEqual([["a", "f1"], ["a", "f2"]]);
    expect(screen.getByRole("heading", { name: /Bina/ })).toBeInTheDocument();
  });

  it("keeps the card and says so when saving fails", async () => {
    vi.mocked(api.acknowledgeSafetyFlag).mockRejectedValue(new Error("offline"));
    render(<SafetyNotices />);
    await userEvent.click(await screen.findByRole("button", { name: "I have checked on Asha" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That did not save");
    expect(screen.getByRole("heading", { name: /Asha/ })).toBeInTheDocument();
  });

  it("never stays silent when the check itself fails", async () => {
    vi.mocked(api.safetyNotices).mockRejectedValue(new Error("down"));
    render(<SafetyNotices />);
    expect(await screen.findByRole("alert")).toHaveTextContent("could not check for safety messages");
  });

  it("drops the paused line once the pause is over, and shows nothing with no notices", async () => {
    vi.mocked(api.safetyNotices).mockResolvedValue({ notices: [notice("a", "Asha", ["f1"], false)], helplines });
    const { unmount } = render(<SafetyNotices />);
    await screen.findByRole("heading", { name: /Asha/ });
    expect(screen.queryByText(/are paused for/)).toBeNull();
    unmount();
    vi.mocked(api.safetyNotices).mockResolvedValue({ notices: [], helplines: [] });
    const { container } = render(<SafetyNotices />);
    await waitFor(() => expect(api.safetyNotices).toHaveBeenCalledTimes(2));
    expect(container).toBeEmptyDOMElement();
  });
});

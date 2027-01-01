import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
const router = { push };
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  staffToken: () => "t",
  familyExport: vi.fn(),
  guardianView: vi.fn(),
  getContextOptions: vi.fn(),
  safetyNotices: vi.fn().mockResolvedValue({ notices: [], helplines: [] }),
  addChild: vi.fn(),
}));
vi.mock("@/lib/agreements-api", async (orig) => ({
  ...(await orig<typeof import("@/lib/agreements-api")>()),
  myAgreements: vi.fn(),
  acceptAgreement: vi.fn(),
  getCatalog: vi.fn(),
}));

import GuardianPage from "@/app/guardian/page";
import * as agreements from "@/lib/agreements-api";
import * as api from "@/lib/api";

const book = (grade: number) => ({ grade, subjects: [{ id: "math" }] });
const agreed = { version: "v", needed: [], agreements: [{ role: "guardian", version: "v", items: [], granted_at: "", complete: true }] };

beforeEach(() => {
  vi.mocked(api.getContextOptions).mockResolvedValue({
    languages: [],
    grades: [9, 10, 12],
    curricula: [
      { id: "cbse", grades: [book(10), book(12)] },
      { id: "other_board", grades: [book(9)] },
    ],
  } as never);
  vi.mocked(api.familyExport).mockResolvedValue({ students: [] });
  vi.mocked(api.guardianView).mockReturnValue(new Promise(() => {}));
  vi.mocked(agreements.myAgreements).mockResolvedValue(agreed);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function fill(pin = "2468") {
  await userEvent.type(await screen.findByLabelText(/first name or nickname/), " Asha ");
  await userEvent.click(screen.getByRole("button", { name: "Class 10" }));
  await userEvent.type(screen.getByLabelText(/Choose a PIN/), pin);
}

describe("a guardian adds a child", () => {
  it("offers the form to a new guardian, then shows the family code and opens the child's page", async () => {
    vi.mocked(api.addChild).mockResolvedValue({ id: "a", family_code: "ABC234" });
    render(<GuardianPage />);
    await fill();
    expect(screen.queryByRole("button", { name: "Class 9" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Add child" }));
    expect(await screen.findByTestId("family-code")).toHaveTextContent("ABC234");
    expect(api.addChild).toHaveBeenCalledWith({ display_name: "Asha", grade: 10, board: "cbse", home_language: "en", pin: "2468" });
    vi.mocked(api.familyExport).mockResolvedValue({ students: [{ id: "a", display_name: "Asha" }] });
    await userEvent.click(screen.getByRole("button", { name: "Go to my page" }));
    await vi.waitFor(() => expect(api.guardianView).toHaveBeenCalledWith("a"));
  });

  it("keeps the button off for a short PIN and says when a sibling has the PIN", async () => {
    vi.mocked(api.addChild).mockRejectedValue(new api.ApiError("x", 409, "pin_in_use"));
    render(<GuardianPage />);
    await fill("246");
    expect(screen.getByRole("button", { name: "Add child" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/Choose a PIN/), "8");
    await userEvent.click(screen.getByRole("button", { name: "Add child" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already has this PIN");
    expect(screen.getByLabelText(/first name or nickname/)).toHaveValue(" Asha ");
  });

  it("asks for the guardian agreement first when it is missing", async () => {
    vi.mocked(agreements.myAgreements).mockResolvedValue({ version: "v", needed: [], agreements: [] });
    vi.mocked(agreements.getCatalog).mockResolvedValue({ role: "guardian", version: "v", items: [{ id: "tutoring", required: true, scope: "tutoring" }] });
    vi.mocked(agreements.acceptAgreement).mockResolvedValue(agreed);
    render(<GuardianPage />);
    await userEvent.click(await screen.findByRole("checkbox"));
    expect(screen.queryByText("Add your child")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Agree/ }));
    expect(await screen.findByRole("heading", { name: "Add your child" })).toBeInTheDocument();
  });

  it("offers a retry when loading fails", async () => {
    vi.mocked(agreements.myAgreements).mockRejectedValueOnce(new Error("down"));
    render(<GuardianPage />);
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Add your child" })).toBeInTheDocument();
  });
});

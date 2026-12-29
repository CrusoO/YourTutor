import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/login/page";
import { studentLogin, today } from "@/lib/api";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: push }), usePathname: () => "/login" }));
vi.mock("@/lib/api", async (orig) => ({
  ...(await orig<typeof import("@/lib/api")>()),
  studentLogin: vi.fn(),
  today: vi.fn(),
  setStudentId: vi.fn(),
  setLocale: vi.fn(),
}));

const failure = (status: number) => Object.assign(new Error("x"), { status });

beforeEach(() => {
  vi.mocked(today).mockResolvedValue({ student_id: "s1", display_name: "Mina" } as never);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function openStudent() {
  render(<LoginPage />);
  await userEvent.click(screen.getByTestId("role-student"));
  return screen.getByTestId("student-form");
}

describe("sign-in sheet", () => {
  it("opens on the Student tab with the code and PIN form, and the Adult tab beside it", () => {
    render(<LoginPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Sign in to Brownie" })).toBeInTheDocument();
    expect(screen.getByTestId("role-student")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("tab-adult")).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("student-form")).toBeInTheDocument();
    expect(screen.queryByText("Who is signing in?")).not.toBeInTheDocument();
  });

  it("the Adult tab explains the email code and sends one route to the email sign-in", async () => {
    render(<LoginPage />);
    await userEvent.click(screen.getByTestId("tab-adult"));
    expect(screen.getByTestId("adult-panel")).toBeInTheDocument();
    expect(screen.queryByTestId("student-form")).not.toBeInTheDocument();
    expect(screen.getByTestId("role-adult")).toHaveAttribute("href", "/staff/login?as=adult");
    await userEvent.click(screen.getByTestId("role-student"));
    expect(screen.getByTestId("student-form")).toBeInTheDocument();
  });

  it("keeps guest secondary, plus the legal links, the draft banner and the language switcher", () => {
    render(<LoginPage />);
    expect(screen.getByTestId("try-guest")).toHaveAttribute("href", "/start");
    expect(screen.getByTestId("legal-links")).toBeInTheDocument();
    expect(screen.getByTestId("draft-banner")).toHaveTextContent(/under legal review/i);
    expect(screen.getByRole("button", { name: "हिन्दी" })).toBeInTheDocument();
  });

  it("has the one-click light/dark switch, a single button", () => {
    render(<LoginPage />);
    const toggle = screen.getByTestId("login-theme-toggle");
    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle).toHaveAccessibleName(/light and dark/i);
  });

  it("the Student tab shows the code and PIN form, with the join and start links", async () => {
    const form = await openStudent();
    expect(form).toBeInTheDocument();
    expect(screen.getByLabelText(/family code/i)).toHaveAttribute("autocomplete", "username");
    expect(screen.getByLabelText(/^pin$/i)).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByRole("link", { name: /join a class/i })).toHaveAttribute("href", "/join");
    expect(screen.getByRole("link", { name: /i am new: start/i })).toHaveAttribute("href", "/start/child");
  });

  it("works from the keyboard: tab to the Adult tab and press Enter", async () => {
    render(<LoginPage />);
    const tab = screen.getByTestId("tab-adult");
    tab.focus();
    expect(tab).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByTestId("adult-panel")).toBeInTheDocument();
  });
});

describe("student form", () => {
  it("posts rather than gets, so a PIN can never land in the URL", async () => {
    await openStudent();
    expect(screen.getByLabelText(/^pin$/i).closest("form")).toHaveAttribute("method", "post");
  });

  it("keeps the button off until the page has hydrated, and off while empty", async () => {
    await openStudent();
    const button = screen.getByRole("button", { name: /^sign in$/i });
    expect(button).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/family code/i), "abcd2345");
    await userEvent.type(screen.getByLabelText(/^pin$/i), "1234");
    expect(button).toBeEnabled();
  });

  it("signs in and lands in the chat", async () => {
    await openStudent();
    await userEvent.type(screen.getByLabelText(/family code/i), " abcd2345 ");
    await userEvent.type(screen.getByLabelText(/^pin$/i), "1234");
    await userEvent.click(screen.getByRole("button", { name: /^sign in$/i }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/ask"));
    expect(studentLogin).toHaveBeenCalledWith("abcd2345", "1234");
  });

  it.each([
    [401, /did not match/i],
    [423, /paused for a while/i],
    [429, /too many tries just now/i],
    [500, /could not sign you in just now/i],
  ])("a %i is said kindly and plainly, with no codes or traces", async (status, text) => {
    vi.mocked(studentLogin).mockRejectedValue(failure(status));
    await openStudent();
    await userEvent.type(screen.getByLabelText(/family code/i), "abcd2345");
    await userEvent.type(screen.getByLabelText(/^pin$/i), "1234");
    fireEvent.submit(screen.getByLabelText(/^pin$/i).closest("form")!);
    const error = await screen.findByTestId("login-error");
    expect(error).toHaveTextContent(text);
    expect(error.textContent).not.toMatch(/\b(401|423|429|500)\b|Error|stack/);
    expect(error.closest("[aria-live]")).toBeTruthy();
    expect(studentLogin).toHaveBeenCalledTimes(1); // a lockout or rate limit is never retried
    expect(push).not.toHaveBeenCalled();
  });
});

describe("after the code and PIN were accepted", () => {
  async function submit() {
    await openStudent();
    await userEvent.type(screen.getByLabelText(/family code/i), "abcd2345");
    await userEvent.type(screen.getByLabelText(/^pin$/i), "1234");
    fireEvent.submit(screen.getByLabelText(/^pin$/i).closest("form")!);
    return screen.findByTestId("login-error");
  }

  it("a 401 on the next call is not called a wrong PIN or a server fault", async () => {
    vi.mocked(studentLogin).mockResolvedValue({ access_token: "t" });
    vi.mocked(today).mockRejectedValue(failure(401));
    const error = await submit();
    expect(error).toHaveTextContent(/were right, but your sign-in was not accepted/i);
    expect(error).not.toHaveTextContent(/did not match|could not sign you in/i);
    expect(push).not.toHaveBeenCalled();
  });

  it("a real server error on the next call says so, differently", async () => {
    vi.mocked(studentLogin).mockResolvedValue({ access_token: "t" });
    vi.mocked(today).mockRejectedValue(failure(500));
    const error = await submit();
    expect(error).toHaveTextContent(/signed in, but we could not load your page/i);
    expect(error).not.toHaveTextContent(/not accepted/i);
  });
});

describe("before hydration", () => {
  it("the server-rendered form already posts and has a disabled submit button", async () => {
    const { renderToString } = await import("react-dom/server");
    const { default: StudentForm } = await import("@/app/login/StudentForm");
    const html = renderToString(<StudentForm mismatch="no" />);
    expect(html).toMatch(/<form[^>]*method="post"/);
    expect(html).toMatch(/<button[^>]*disabled[^>]*type="submit"|<button[^>]*type="submit"[^>]*disabled/);
  });
});

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TaskLinkPanel from "@/components/staff/TaskLinkPanel";
import { topicFromSearch } from "@/lib/chat/share";

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the teacher's question link", () => {
  it("shows nothing to share until a question is written", () => {
    render(<TaskLinkPanel />);
    expect(screen.queryByTestId("tasklink-url")).toBeNull();
    expect(screen.getByRole("button", { name: "Share the link" })).toBeDisabled();
  });

  it("builds a link that opens Brownie on exactly that question, and it round-trips", async () => {
    render(<TaskLinkPanel />);
    await userEvent.type(screen.getByLabelText("The question"), "Solve 3x + 5 = 26");
    const url = screen.getByTestId("tasklink-url").textContent ?? "";
    expect(url).toContain("/ask?topic=");
    expect(topicFromSearch(url.slice(url.indexOf("?")))).toBe("Solve 3x + 5 = 26");
  });

  it("holds only the question: nothing is sent anywhere while the teacher makes or shares it", async () => {
    Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } });
    render(<TaskLinkPanel />);
    await userEvent.type(screen.getByLabelText("The question"), "Solve 3x + 5 = 26");
    await userEvent.click(screen.getByRole("button", { name: "Share the link" }));
    expect(await screen.findByRole("status")).toHaveTextContent("The link is copied.");
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.getByTestId("teacher-tasklink")).toHaveTextContent("no class, no names and no results");
  });
});

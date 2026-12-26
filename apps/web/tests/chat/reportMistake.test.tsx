import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReportMistake } from "@/components/chat/ReportMistake";

afterEach(cleanup);

describe("Report a mistake under a lesson", () => {
  it("sends one reason code, no text, and shuts the choices after the first tap", async () => {
    const report = vi.fn(async () => true);
    const user = userEvent.setup();
    render(<ReportMistake report={report} />);
    await user.click(screen.getByRole("button", { name: "Report a mistake" }));
    expect(screen.queryByRole("textbox")).toBeNull();
    await user.dblClick(screen.getByRole("button", { name: "A number is wrong" }));
    await waitFor(() => expect(report).toHaveBeenCalledTimes(1));
    expect(report).toHaveBeenCalledWith("wrong_number");
    expect(screen.queryByRole("button", { name: "A number is wrong" })).toBeNull();
    expect(screen.getByTestId("report-thanks")).toHaveTextContent("Nothing you typed was sent");
  });

  it("says so when it could not send, and lets the learner try again", async () => {
    const report = vi.fn(async () => false);
    const user = userEvent.setup();
    render(<ReportMistake report={report} />);
    await user.click(screen.getByRole("button", { name: "Report a mistake" }));
    await user.click(screen.getByRole("button", { name: "It is confusing" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("could not send"));
    expect(screen.getByRole("button", { name: "Report a mistake" })).toBeInTheDocument();
  });

  it("says thank you only after the request succeeds, never both lines", async () => {
    let finish: (ok: boolean) => void = () => {};
    const report = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    const user = userEvent.setup();
    render(<ReportMistake report={report} />);
    await user.click(screen.getByRole("button", { name: "Report a mistake" }));
    await user.click(screen.getByRole("button", { name: "It is confusing" }));
    expect(screen.queryByTestId("report-thanks")).toBeNull(); // still sending
    expect(screen.queryByRole("button", { name: "It is confusing" })).toBeNull(); // no second tap
    finish(true);
    await waitFor(() => expect(screen.getByTestId("report-thanks")).toBeInTheDocument());
    expect(screen.getAllByRole("status")).toHaveLength(1);
  });
});

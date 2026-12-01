import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import StageModes from "@/components/jarvis/StageModes";
import VideoStage from "@/components/jarvis/VideoStage";
import WhiteBoard from "@/components/jarvis/WhiteBoard";

afterEach(cleanup);

/** The stage's three parts: the switch, the whiteboard and the video. */
describe("the stage switch", () => {
  it("shows which of picture, board and video is on, and changes it when pressed", () => {
    const onChange = vi.fn();
    render(<StageModes mode="board" onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Board" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Picture" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Video" }));
    expect(onChange).toHaveBeenCalledWith("video");
    fireEvent.click(screen.getByRole("button", { name: "Picture" }));
    expect(onChange).toHaveBeenLastCalledWith("picture");
  });
});

describe("the whiteboard", () => {
  it("starts empty with the hint, tools that can be chosen, and undo and clear off until there is something to undo", () => {
    render(<WhiteBoard />);
    expect(screen.getByText(/Draw or write here/)).toBeDefined();
    expect((screen.getByRole("button", { name: "Undo" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Clear" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Eraser" }));
    expect(screen.getByRole("button", { name: "Eraser" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Red pen" }));
    expect(screen.getByRole("button", { name: "Red pen" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Pen" }).getAttribute("aria-pressed")).toBe("true"); // choosing a colour goes back to the pen
  });
});

describe("the whiteboard's worked steps", () => {
  const lines = [{ text: "Write the formula." , math: "1/v + 1/u = 1/f" }, { text: "Put the numbers in." }, { text: "Solve for v." }];
  it("writes only the steps shown, marks the newest, and keeps the answer back until it is allowed", () => {
    const { rerender } = render(<WhiteBoard notes={{ lines, shown: 2, answers: ["v = 15 cm"], showAnswer: false }} />);
    const notes = screen.getByTestId("jv-wb-notes");
    expect(notes.querySelectorAll("li")).toHaveLength(2);
    expect(notes.querySelectorAll("li.now")).toHaveLength(1);
    expect(notes.querySelector("li.now")?.textContent).toContain("Put the numbers in.");
    expect(screen.getByText("1/v + 1/u = 1/f")).toBeDefined();
    expect(screen.queryByText(/v = 15 cm/)).toBeNull();
    rerender(<WhiteBoard notes={{ lines, shown: 3, answers: ["v = 15 cm"], showAnswer: true }} />);
    expect(screen.getByTestId("jv-wb-notes").querySelectorAll("li")).toHaveLength(3);
    expect(screen.getByText(/v = 15 cm/)).toBeDefined();
  });
  it("shows no notes and keeps the drawing hint when nothing has been written yet", () => {
    render(<WhiteBoard notes={{ lines, shown: 0, answers: [], showAnswer: false }} />);
    expect(screen.queryByTestId("jv-wb-notes")).toBeNull();
    expect(screen.getByText(/Draw or write here/)).toBeDefined();
  });
});

describe("the video", () => {
  it("says plainly that there is no video yet and keeps its controls switched off", () => {
    render(<VideoStage src={null} />);
    expect(screen.getByText("No video for this topic yet")).toBeDefined();
    expect((screen.getByRole("button", { name: "Play" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByLabelText("Seek in the video") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Playback speed" }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("shows a player with working controls when there is a video", () => {
    const { container } = render(<VideoStage src="/v/atom.mp4" />);
    expect(container.querySelector("video")?.getAttribute("src")).toBe("/v/atom.mp4");
    expect((screen.getByRole("button", { name: "Play" }) as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Playback speed" }));
    expect(screen.getByRole("button", { name: "Playback speed" }).textContent).toBe("1.5×");
  });
});

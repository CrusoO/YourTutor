import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import StageModes from "@/components/jarvis/StageModes";
import VideoStage from "@/components/jarvis/VideoStage";
import WhiteBoard from "@/components/jarvis/WhiteBoard";

afterEach(cleanup);

/** The stage's three parts: the switch, the whiteboard and the video. */
describe("the stage switch", () => {
  it("shows which of picture, board and video is on, and changes it when pressed (a tablist now, so aria-selected, not aria-pressed)", () => {
    const onChange = vi.fn();
    render(<StageModes mode="board" onChange={onChange} />);
    expect(screen.getByRole("tablist", { name: "What to show" })).toBeDefined();
    expect(screen.getByRole("tab", { name: "Board" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "Picture" }).getAttribute("aria-selected")).toBe("false");
    fireEvent.click(screen.getByRole("tab", { name: "Video" }));
    expect(onChange).toHaveBeenCalledWith("video");
    fireEvent.click(screen.getByRole("tab", { name: "Picture" }));
    expect(onChange).toHaveBeenLastCalledWith("picture");
  });

  it("keeps one tab in the tab order and moves with the arrow keys", () => {
    const onChange = vi.fn();
    render(<StageModes mode="picture" onChange={onChange} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.getAttribute("tabindex"))).toEqual(["0", "-1", "-1"]);
    fireEvent.keyDown(tabs[0]!, { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("board");
    fireEvent.keyDown(tabs[0]!, { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith("video"); // wraps round
    fireEvent.keyDown(tabs[0]!, { key: "End" });
    expect(onChange).toHaveBeenLastCalledWith("video");
  });

  it("leaves the picture tab out when there is no picture", () => {
    render(<StageModes mode="board" onChange={() => {}} picture={false} />);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Board", "Video"]);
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

describe("the video's three states", () => {
  it("EMPTY: a 16:9 frame with a heading and one line of help, controls switched off", () => {
    const { container } = render(<VideoStage src={null} />);
    expect(screen.getByRole("heading", { level: 2, name: "No video for this topic yet" })).toBeDefined();
    expect(container.querySelector(".jv-video-empty > span:last-child")?.textContent).toBe("When one is ready for this topic, it plays here.");
    expect(container.querySelector(".jv-video-frame")).not.toBeNull();
    expect(container.querySelector("video, iframe")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("LOADING: says it is getting the video ready, as a status, with the controls still off", () => {
    const { container } = render(<VideoStage src={null} loading />);
    expect(screen.getByRole("status")).toHaveTextContent("Getting the video ready");
    expect(screen.queryByText("No video for this topic yet")).toBeNull();
    expect(container.querySelector(".jv-video-frame")).not.toBeNull();
    expect((screen.getByRole("button", { name: "Play" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("PLAYING (test-only prop): a sandboxed iframe fills the same 16:9 frame, and the player bar is not drawn for it", () => {
    const { container } = render(<VideoStage src={null} embed={{ src: "/story/atom/index.html", title: "Atoms, the story" }} />);
    const frame = container.querySelector(".jv-video-frame");
    const iframe = frame?.querySelector("iframe");
    expect(iframe?.getAttribute("src")).toBe("/story/atom/index.html");
    expect(iframe?.getAttribute("sandbox")).toBe("allow-scripts allow-same-origin");
    expect(iframe?.getAttribute("title")).toBe("Atoms, the story");
    expect(screen.queryByText("No video for this topic yet")).toBeNull();
    expect(screen.queryByRole("button", { name: "Play" })).toBeNull();
  });

  it("PLAYING with a video file keeps working: a video element in the same frame, controls on", () => {
    const { container } = render(<VideoStage src="/v/atom.mp4" />);
    expect(container.querySelector(".jv-video-frame video")?.getAttribute("src")).toBe("/v/atom.mp4");
    expect((screen.getByRole("button", { name: "Play" }) as HTMLButtonElement).disabled).toBe(false);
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

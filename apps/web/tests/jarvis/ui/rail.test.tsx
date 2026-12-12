import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Rail from "@/components/jarvis/Rail";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe("the tutor rail", () => {
  it("shows Learn, Practice and Progress as unavailable and offers Sign in when nobody is signed in", () => {
    render(<Rail onNew={() => {}} />);
    for (const name of ["Learn", "Practice", "Progress"]) {
      expect(screen.getByRole("button", { name })).toBeDisabled();
    }
    expect(screen.getByTestId("jv-rail-signin")).toHaveAttribute("href", "/login");
  });

  it("opens the signed-in screens and offers Sign out once a student is on this device, and goes back after signing out", async () => {
    window.localStorage.setItem("yt_token", "t");
    render(<Rail onNew={() => {}} />);
    expect(await screen.findByTestId("jv-rail-subjects")).toHaveAttribute("href", "/subjects");
    expect(screen.getByTestId("jv-rail-today")).toHaveAttribute("href", "/today");
    expect(screen.getByTestId("jv-rail-chapters")).toHaveAttribute("href", "/chapters");
    expect(screen.queryByTestId("jv-rail-signin")).toBeNull();
    fireEvent.click(screen.getByTestId("jv-rail-signout"));
    expect(window.localStorage.getItem("yt_token")).toBeNull();
    expect(await screen.findByTestId("jv-rail-signin")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Learn" })).toBeDisabled();
  });
});

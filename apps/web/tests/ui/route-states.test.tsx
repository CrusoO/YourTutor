import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { existsSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import RouteError from "../../app/error";
import RouteLoading from "../../app/loading";

afterEach(cleanup);

describe("route loading and error screens", () => {
  it("loading is a polite skeleton with a spoken status", () => {
    render(<RouteLoading />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
  });

  it("error says one neutral sentence, never prints the exception, and retries on a tap", async () => {
    const reset = vi.fn();
    render(<RouteError error={new Error("secret stack detail at db.ts:42")} reset={reset} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(document.body.textContent).not.toMatch(/secret|db\.ts/);
    const retry = screen.getByRole("button", { name: "Try again" });
    expect(retry.className).toMatch(/min-h-\[44px\]/);
    await userEvent.click(retry);
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it("the main app routes have their own loading screen, and the root has an error screen and a global one", () => {
    for (const f of ["app/loading.tsx", "app/error.tsx", "app/global-error.tsx", "app/subjects/loading.tsx", "app/chapters/loading.tsx", "app/today/loading.tsx"]) {
      expect(existsSync(f), f).toBe(true);
    }
  });
});

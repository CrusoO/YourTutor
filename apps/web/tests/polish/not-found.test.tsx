import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import NotFound from "@/app/not-found";

afterEach(cleanup);

describe("404 page", () => {
  it("has a main landmark, one h1 and one link back to Ask Brownie", () => {
    render(<NotFound />);
    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent("Go to Ask Brownie");
    expect(links[0].getAttribute("href")).toBe("/ask");
  });

  it("takes its colours from the theme tokens, never a fixed colour", () => {
    const { container } = render(<NotFound />);
    const html = container.innerHTML;
    expect(html).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(html).not.toMatch(/color:\s*(black|white|#)/i);
  });
});

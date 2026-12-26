import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const reset = vi.fn();
vi.mock("@/lib/jarvis/answer", () => ({ resetAnswerAccess: () => reset() }));
vi.mock("@/lib/api", () => ({ clearStudent: vi.fn(), hasStudentToken: () => true }));

import Rail from "@/components/jarvis/Rail";

afterEach(cleanup);

describe("signing out", () => {
  it("forgets the remembered answer-lane access, so the next learner is checked again", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    render(<Rail onNew={() => undefined} />);
    fireEvent.click(screen.getByTestId("jv-rail-signout"));
    expect(reset).toHaveBeenCalledTimes(1);
  });
});

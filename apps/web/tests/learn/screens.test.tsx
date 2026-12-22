import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChaptersPage from "@/app/chapters/page";
import SubjectsPage from "@/app/subjects/page";
import { getChapters } from "@/lib/api";

const student: { current: null | Record<string, unknown> } = { current: null };

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }), useParams: () => ({ id: "CH.ONE" }) }));
vi.mock("@/lib/useStudent", () => ({ useStudent: () => student.current }));
vi.mock("@/lib/api", () => ({
  getChapters: vi.fn(),
  getChapterSkills: vi.fn(),
  startSession: vi.fn(),
  answerOnboarding: vi.fn(),
  locale: () => "en",
}));

const ASHA = { student_id: "stu-1", display_name: "Asha", remaining_active_minutes: 24, resume: null };

beforeEach(() => {
  student.current = ASHA;
  vi.mocked(getChapters).mockResolvedValue({
    student_id: "stu-1",
    subject: "math",
    chapters: [
      { id: "CH.ONE", title: "Linear equations", live: true, status: "learning", recommended: true, skills_total: 12, skills_can_do_it: 3 },
      { id: "CH.SOON", title: "Triangles", live: false, status: "coming_soon", recommended: false, skills_total: 0, skills_can_do_it: 0 },
    ],
  } as never);
});
afterEach(cleanup);

describe("Learn: subjects", () => {
  it("shows Maths as the one way in, and Physics, Chemistry and Biology as Coming next, never as links", () => {
    render(<SubjectsPage />);
    expect(screen.getByTestId("subject-math")).toHaveAttribute("href", "/chapters");
    for (const name of ["Physics", "Chemistry", "Biology"]) {
      const card = screen.getByTestId(`subject-${name.toLowerCase()}`);
      expect(card).toHaveTextContent(name);
      expect(card).toHaveTextContent("Coming next");
      expect(card).toHaveAttribute("aria-disabled", "true");
      expect(card.closest("a")).toBeNull();
    }
  });

  it("has one filled button: Resume is the filled one when nothing else is offered", () => {
    student.current = { ...ASHA, resume: { session_id: "s1", type: "practice" } };
    render(<SubjectsPage />);
    expect(screen.getByRole("button", { name: /continue|resume/i }).className).not.toMatch(/secondary|ghost/);
  });

  it("while the student loads, shows a loading status and not a bare ellipsis", () => {
    student.current = null;
    render(<SubjectsPage />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    expect(screen.queryByText("…")).toBeNull();
  });
});

describe("Learn: chapters", () => {
  it("marks a chapter that is not ready as Coming soon and dashed, not a link", async () => {
    render(<ChaptersPage />);
    const soon = await screen.findByTestId("chapter-CH.SOON");
    expect(soon).toHaveAttribute("aria-disabled", "true");
    expect(soon.className).toMatch(/soon/);
    expect(soon.closest("a")).toBeNull();
    expect(within(screen.getByTestId("chapter-CH.ONE")).getByText(/3\/12/)).toBeInTheDocument();
  });

  it("while it loads, shows a loading status and not a bare ellipsis", () => {
    student.current = null;
    render(<ChaptersPage />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
  });
});

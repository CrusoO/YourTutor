import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import ObjectReview from "@/components/jarvis/ObjectReview";
import { PERSON_CHECKS, REF_MAX, signatureProblems, type Signature } from "@/lib/jarvis/scene/signature";
import { STRUCTURE } from "@/lib/jarvis/scene/structure-check";

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

const N = STRUCTURE.heart.rules.length;

async function fillEverything(user: ReturnType<typeof userEvent.setup>) {
  for (let i = 0; i < N; i++) {
    await user.click(screen.getByTestId(`ok-${i}`));
    await user.type(screen.getByTestId(`ref-${i}`), "Class 10, circulation figure");
  }
  for (const c of PERSON_CHECKS) await user.click(screen.getByTestId(`person-${c.id}`));
  await user.type(screen.getByTestId("reviewer"), "Asha Rai");
}

describe("the reviewer's checklist page", () => {
  it("shows every written fact for the object, with the result of measuring it on the 3D model", async () => {
    render(<ObjectReview />);
    const list = screen.getByTestId("facts");
    expect(within(list).getAllByRole("listitem")).toHaveLength(N);
    expect(within(list).getByText(/right atrium sits on the patient's right/i)).toBeInTheDocument();
    await waitFor(() => expect(within(list).getAllByText(/Measured on the 3D model: holds/)).toHaveLength(N), { timeout: 8000 });
  });

  it("does not offer a signature until every fact, source pointer, person check and the name are in", async () => {
    const user = userEvent.setup();
    render(<ObjectReview />);
    await waitFor(() => expect(screen.getByTestId("missing")).not.toHaveTextContent("the measuring to finish"), { timeout: 8000 });
    expect(screen.queryByTestId("sign-out")).toBeNull();
    expect(screen.getByTestId("missing")).toHaveTextContent("your name");
    await fillEverything(user);
    expect(await screen.findByTestId("sign-out")).toBeInTheDocument();
  }, 40000);

  it("a flagged fact blocks signing until it is changed back", async () => {
    const user = userEvent.setup();
    render(<ObjectReview />);
    await waitFor(() => expect(screen.getByTestId("missing")).not.toHaveTextContent("the measuring to finish"), { timeout: 8000 });
    await fillEverything(user);
    await screen.findByTestId("sign-out");
    await user.click(screen.getByTestId("flag-0"));
    expect(screen.queryByTestId("sign-out")).toBeNull();
    expect(screen.getByTestId("missing")).toHaveTextContent("the flagged facts to be fixed");
  }, 40000);

  it("the signature it produces passes the release rules for exactly these facts, and holds only pointers, never long text", async () => {
    const user = userEvent.setup();
    render(<ObjectReview />);
    await waitFor(() => expect(screen.getByTestId("missing")).not.toHaveTextContent("the measuring to finish"), { timeout: 8000 });
    await fillEverything(user);
    const out = JSON.parse((await screen.findByTestId("signature")).textContent ?? "{}") as Record<string, Signature>;
    expect(Object.keys(out)).toEqual(["heart"]);
    expect(await signatureProblems(out.heart, STRUCTURE.heart.rules)).toEqual([]);
    expect(out.heart.reviewer).toBe("Asha Rai");
    expect(out.heart.refs.every((r) => r.length <= REF_MAX)).toBe(true);
    expect(Object.keys(out.heart).sort()).toEqual(["date", "factsHash", "personChecks", "refs", "reviewer"]);
  }, 40000);

  it("limits a source pointer to a short citation, so a pasted paragraph cannot get in", () => {
    render(<ObjectReview />);
    const box = screen.getByTestId("ref-0") as HTMLInputElement;
    expect(box.maxLength).toBe(REF_MAX);
    fireEvent.change(box, { target: { value: `${"word ".repeat(60)}` } });
    expect(box.value.length).toBeLessThanOrEqual(REF_MAX);
  });

  it("keeps a half-finished review on this device and reloads it", async () => {
    const user = userEvent.setup();
    const first = render(<ObjectReview />);
    await user.type(screen.getByTestId("reviewer"), "Asha Rai");
    await user.click(screen.getByTestId("ok-0"));
    first.unmount();
    render(<ObjectReview />);
    expect((screen.getByTestId("reviewer") as HTMLInputElement).value).toBe("Asha Rai");
    expect(screen.getByTestId("ok-0")).toHaveAttribute("aria-pressed", "true");
  });
});

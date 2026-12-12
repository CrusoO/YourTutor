import { describe, expect, it } from "vitest";
import fixture from "../fixtures/scope-parity.json";
import { scopeFromTable, type ScopeTable } from "@/lib/jarvis/scope";
import { routeText } from "@/lib/jarvis/router";
import { FAMILIES } from "@/lib/jarvis/families";

const scope = scopeFromTable(fixture.table as unknown as ScopeTable);

describe("scope on the device matches the API", () => {
  for (const c of fixture.cases) {
    it(c.q, () => {
      const v = scope(c.q);
      expect(v.kind).toBe(c.kind);
      if (c.kind === "in_syllabus") expect(v.chapter).toBe(c.chapter);
    });
  }
});

describe("the tutor says so when a question is not in the class", () => {
  const ctx = { screen: () => "ok" as const, families: FAMILIES, scope };
  it("off-topic text gets the honest line", () => {
    const r = routeText("who won the world cup in 2011", ctx);
    expect(r.kind).toBe("unsure");
    expect(r.reason).toBe("off_syllabus");
  });
  it("without a class table nothing changes", () => {
    const r = routeText("who won the world cup in 2011", { screen: () => "ok" as const, families: FAMILIES });
    expect(r.reason).toBe("no_family");
  });
  it("a class topic is not called off topic", () => {
    expect(routeText("tell me about magnets please", ctx).reason).not.toBe("off_syllabus");
  });
});

describe("a quadratic inside a sentence asks for the equation alone", () => {
  const ctx = { screen: () => "ok" as const, families: FAMILIES, scope };
  it("explains what to type", () => {
    expect(routeText("i am stuck, x^2 - 5x + 6 = 0, what do i do first", ctx).reason).toBe("equation_alone");
    expect(routeText("solve x² = 9", ctx).kind).toBe("solve"); // alone, the solver checks it
  });
});

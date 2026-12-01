import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { PERSON_CHECKS, REF_MAX, canonicalFacts, factsHash, signatureProblems, type Signature } from "@/lib/jarvis/scene/signature";
import { STRUCTURE, type Rule } from "@/lib/jarvis/scene/structure-check";

const SIGS = JSON.parse(readFileSync(resolve(process.cwd(), "../../packages/shared/fixtures/scene_objects/signatures.json"), "utf-8")) as Record<string, Signature | string>;
const signed = Object.entries(SIGS).filter(([k]) => !k.startsWith("_")) as Array<[string, Signature]>;

const rules: Rule[] = [
  { rel: "left_of", a: "x", b: "y", fact: "X is to the left of Y in the picture." },
  { rel: "count_at_least", a: "z", n: 2, fact: "There are at least two Z in the picture." },
];
const good = async (): Promise<Signature> => ({
  reviewer: "Asha Rai",
  date: "2026-12-01",
  factsHash: await factsHash(rules),
  refs: ["Class 10, circulation figure", "Class 10, cells chapter"],
  personChecks: PERSON_CHECKS.map((c) => c.id),
});

describe("a signature belongs to exact facts", () => {
  it("the same facts always hash the same, whatever order their fields were written in, and any change to a fact changes the hash", async () => {
    const reordered: Rule[] = rules.map((r) => Object.fromEntries(Object.entries(r).reverse()) as Rule);
    expect(canonicalFacts(reordered)).toBe(canonicalFacts(rules));
    expect(await factsHash(reordered)).toBe(await factsHash(rules));
    const changed = [{ ...rules[0], a: "y", b: "x" }, rules[1]];
    expect(await factsHash(changed)).not.toBe(await factsHash(rules));
    expect(await factsHash(rules)).toMatch(/^sha256-[0-9a-f]{64}$/);
  });

  it("accepts a complete signature and says plainly what is wrong with an incomplete one", async () => {
    expect(await signatureProblems(await good(), rules)).toEqual([]);
    expect(await signatureProblems(undefined, rules)).toEqual(["there is no signature"]);
    expect(await signatureProblems({ ...(await good()), reviewer: " " }, rules)).toContain("no reviewer name");
    expect(await signatureProblems({ ...(await good()), date: "yesterday" }, rules)).toContain("no valid date");
    expect(await signatureProblems({ ...(await good()), refs: ["Class 10, circulation figure"] }, rules)).toContain("there must be one source pointer for every fact");
    expect(await signatureProblems({ ...(await good()), refs: ["Class 10, circulation figure", ""] }, rules)).toContain("fact 2 has no source pointer");
    expect((await signatureProblems({ ...(await good()), refs: ["ok pointer", "x".repeat(REF_MAX + 1)] }, rules)).join(" ")).toMatch(/not text from a book/);
    expect(await signatureProblems({ ...(await good()), personChecks: ["looks_like"] }, rules)).toContain('the check "level" was not ticked');
  });

  it("goes stale the moment a fact changes after signing", async () => {
    const sig = await good();
    const edited = [{ ...rules[0], fact: "X is to the right of Y in the picture." }, rules[1]];
    expect(await signatureProblems(sig, edited)).toEqual(["the facts changed after this was signed"]);
  });
});

describe("release gate: an object is reviewed only while its signature is complete and matches its facts", () => {
  it("every object that says reviewed has a good signature, and every good signature is marked reviewed", async () => {
    for (const [id, e] of Object.entries(STRUCTURE)) {
      const sig = SIGS[id] as Signature | undefined;
      if (e.reviewed) expect(await signatureProblems(sig, e.rules), `${id} says reviewed but its signature is not good`).toEqual([]);
      else if (sig) expect(await signatureProblems(sig, e.rules), `${id} has a signature that no longer fits its facts (or is incomplete): sign again`).not.toEqual([]);
    }
  });

  it("a signature names an object that exists", () => {
    for (const [id] of signed) expect(STRUCTURE[id], `signatures.json names ${id}, which has no facts`).toBeDefined();
  });
});

import { describe, expect, it } from "vitest";
import { items, PLACEHOLDER } from "@/lib/agreement-copy";

const aiItems = [items.guardian.ai_processing, items.adult.ai_processing];

describe("the sign-up text is the only AI disclosure (ADR 0006)", () => {
  it("names the provider, Anthropic (Claude), and leaves no placeholder in the AI item", () => {
    for (const item of aiItems) {
      expect(item.detail).toContain("Anthropic (Claude)");
      expect(item.detail).not.toContain(PLACEHOLDER);
      expect(item.label + item.detail).not.toMatch(/\[|PLACEHOLDER/);
    }
  });

  it("says typed questions may be sent to the AI after emails, phone numbers and links are removed", () => {
    for (const item of aiItems) {
      expect(item.detail).toMatch(/typed (school )?questions? may be sent to the AI/i);
      expect(item.detail).toMatch(/emails, phone numbers and links/i);
      expect(item.detail).toMatch(/removed/i);
    }
  });

  it("never says Brownie is an AI tutor (the owner chose no such line)", () => {
    const everything = JSON.stringify(items);
    expect(everything).not.toMatch(/AI tutor/i);
  });

  it("keeps the optional typed-question scope's wording unchanged and unused as a requirement", () => {
    expect(items.guardian.ai_help_typed.detail).toMatch(/Optional/);
  });
});

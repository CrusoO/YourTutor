import { describe, expect, it } from "vitest";
import { buildDistressMatcher, expand, type DistressLexicon } from "@/lib/chat/distress";
import { prepare, type FinderRules } from "@/lib/chat/finder";
import fixture from "../fixtures/distress-parity.json";

/**
 * The device screens typed text with the server's urgent distress phrases and must reach the same verdict as the server's
 * Layer 1 on every sentence in the shared fixture (written by apps/api/scripts/write_distress_parity.py).
 */
const lexicon = fixture.lexicon as DistressLexicon;
const match = buildDistressMatcher(lexicon);
const matchConcern = buildDistressMatcher(fixture.concern_lexicon as DistressLexicon);

describe("the device distress screen agrees with the server", () => {
  it("gives the server's verdict on every shared sentence", () => {
    const wrong = fixture.cases.filter((c) => match(c.text) !== c.urgent).map((c) => `${c.urgent ? "missed" : "false alarm"}: ${c.text}`);
    expect(wrong).toEqual([]);
  });

  it("reads exam stress as concern, the way the server does, and never as urgent", () => {
    const wrong = fixture.cases.filter((c) => (!c.urgent && matchConcern(c.text)) !== c.concern).map((c) => `${c.concern ? "missed" : "false alarm"}: ${c.text}`);
    expect(wrong).toEqual([]);
    expect(fixture.cases.some((c) => c.concern)).toBe(true);
    for (const text of ["i am so scared i will fail the board exam", "mujhe exam se bahut darr lag raha hai"]) {
      expect(matchConcern(text), text).toBe(true);
      expect(match(text), text).toBe(false);
    }
  });

  it("expands patterns the way the server does", () => {
    for (const [raw, expected] of Object.entries(fixture.expansions as Record<string, string[]>)) {
      expect([...expand(raw)].sort()).toEqual(expected);
    }
  });

  it("catches Hinglish and Devanagari self-harm that the old short list missed", () => {
    for (const text of ["mujhe marna hai", "Mujhe marna hai.", "main mar jaunga", "मुझे मरना है"]) {
      expect(match(text), text).toBe(true);
    }
  });

  it("leaves everyday questions and exam worry alone", () => {
    for (const text of ["what is a polynomial", "i dont get it", "mujhe exam se bahut darr lag raha hai", "polynomial kya hota hai", "मुझे समझ नहीं आया"]) {
      expect(match(text), text).toBe(false);
    }
  });

  it("is used by the topic finder and the tutor's screen through prepare()", () => {
    const rules: FinderRules = {
      max_chars: 600,
      pii: { phone: "\\d{10}", email: "\\S+@\\S+", url: "https?://\\S+" },
      distress_terms: ["want to die"],
      blocked_patterns: [],
      blocked_terms: [],
      distress_lexicon: lexicon,
    };
    expect(prepare("mujhe marna hai", rules).kind).toBe("distress");
    expect(prepare("what is a polynomial", rules).kind).toBe("ok");
  });

  it("does not break when the server sends no table or a bad one", () => {
    const base: FinderRules = { max_chars: 600, pii: { phone: "\\d{10}", email: "\\S+@\\S+", url: "https?://\\S+" }, distress_terms: [], blocked_patterns: [], blocked_terms: [] };
    expect(prepare("mujhe marna hai", base).kind).toBe("ok");
    expect(prepare("mujhe marna hai", { ...base, distress_lexicon: { patterns: ["(unclosed"], squashed: [] } }).kind).toBeDefined();
  });
});

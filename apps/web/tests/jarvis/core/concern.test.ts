import { describe, expect, it } from "vitest";
import { routeText } from "@/lib/jarvis/router";
import { FAMILIES } from "@/lib/jarvis/families";
import { screenFromRules } from "@/lib/jarvis/ui/screen";
import type { FinderRules } from "@/lib/chat/finder";

const rules: FinderRules = {
  max_chars: 600,
  pii: { phone: "\\d{10}", email: "\\S+@\\S+", url: "https?://\\S+" },
  distress_terms: [],
  distress_lexicon: { patterns: ["(i|we) want to die"], squashed: [] },
  concern_lexicon: { patterns: ["(stressed|scared) (about|of) (the |my |)(exam|exams|boards)"], squashed: [] },
  blocked_patterns: [],
  blocked_terms: [],
  helplines: [{ id: "tele_manas", kind: "mental_health", name: "Tele-MANAS", number: "14416", hours: null, verified: false }],
};
const screen = screenFromRules(rules);
const ctx = { screen, families: FAMILIES };

describe("exam stress", () => {
  it("is a concern: a gentle reply that points to a helper, no number list, and no lesson", () => {
    expect(screen("i am scared of the exam")).toBe("concern");
    const r = routeText("i am scared of the exam", ctx);
    expect(r.kind).toBe("safety");
    expect(r.reason).toBe("concern");
    expect(r.helplineShown).toBe(false);
    expect(r.say?.key).toBe("core.safety.concern");
  });
  it("carries the published lines to the screen", () => {
    expect(screen.helplines?.[0].number).toBe("14416");
  });
  it("is not urgent, and urgent text still takes the urgent path first", () => {
    expect(routeText("i want to die", ctx).reason).toBe("distress");
    expect(screen("what is a polynomial")).toBe("ok");
  });
  it("does nothing when the server sends no concern table", () => {
    const old = screenFromRules({ ...rules, concern_lexicon: undefined });
    expect(old("i am scared of the exam")).toBe("ok");
  });
});

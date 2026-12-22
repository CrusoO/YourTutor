import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { uiCopy } from "../../lib/jarvis/copy.ui.en";

const frame = readFileSync("components/AppFrame.tsx", "utf8");

describe("step 6 leftovers", () => {
  it("/dev/video is a bare page, like /dev/ui", () => {
    const list = /const BARE = \[(.*)\];/.exec(frame)?.[1] ?? "";
    expect(list).toContain("dev\\/video");
  });
  it("the composer placeholder is short enough for a phone", () => {
    expect(uiCopy["ui.composer.placeholder"]).toBe("Type a question");
  });
  it("page titles use the serif face on the app screens and on sign-in", () => {
    expect(readFileSync("app/globals.css", "utf8")).toMatch(/\.phone h1 \{[^}]*font-family: var\(--ff-serif\)/);
    expect(readFileSync("app/login/login.module.css", "utf8")).toMatch(/\.heading \{[^}]*font-family: var\(--ff-serif\)/);
  });
  it("the old classic top bar styles are gone", () => {
    expect(readFileSync("app/globals.css", "utf8")).not.toMatch(/\.st-(bar|brand|link)\b/);
  });
  it("the app pages leave room above the title and under the language switch", () => {
    const css = readFileSync("app/globals.css", "utf8");
    expect(css).toMatch(/\.app-shell \.phone \{[^}]*padding-top: 1\.5rem/);
    expect(css).toMatch(/\.phone \.lang \{[^}]*margin-bottom: 1rem/);
  });
});

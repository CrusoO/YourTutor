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
});

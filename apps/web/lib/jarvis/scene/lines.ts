import { copy } from "../copy";
import { SCENES } from "./library";

/**
 * Every line that is spoken from authored text and therefore gets a pre-recorded voice: the hello, the scene intro, and each
 * scene's beats and recap. The recording script and the test that keeps recordings and words in step both read this list.
 */
export function authoredLines(): string[] {
  const lines = [copy({ key: "ui.hello" }), copy({ key: "ui.intro.how" }), copy({ key: "ui.scene.intro" })];
  for (const s of SCENES) {
    for (const b of s.beats) lines.push(copy(b.say));
    lines.push(copy({ key: "ui.scene.recap", params: { title: copy(s.title) } }));
  }
  return [...new Set(lines.map((l) => l.trim()).filter(Boolean))];
}

import { askCopy } from "./copy.ask.en";
import type { AskFn, AskResult } from "./ask-types";

/** A deterministic AskFn for tests: returns the configured result and records the questions it was given. Never touches the network. */
export function fakeAsk(result?: AskResult): AskFn & { calls: string[] } {
  const fn = (async (question: string) => {
    fn.calls.push(question);
    return result ?? { ok: true, text: "A fake answer in words.", label: askCopy["ask.label"] };
  }) as AskFn & { calls: string[] };
  fn.calls = [];
  return fn;
}

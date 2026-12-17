"use client";

import { copy } from "@/lib/jarvis/copy";

export type Sure = "guess" | "fair" | "very";
const OPTIONS: Sure[] = ["guess", "fair", "very"];

/**
 * "How sure are you?" before an answer is checked, once per lesson and always optional. Saying it first lets Brownie show the learner
 * whether their feeling of knowing matched the result, which is the most reliable way to fix overconfidence. Nothing is sent anywhere.
 */
export default function Confidence({ value, onPick }: { value: Sure | null; onPick: (v: Sure | null) => void }) {
  return (
    <div className="jv-sure" role="group" aria-label={copy({ key: "ui.sure.label" })} data-testid="jv-sure">
      <span className="jv-sure-q">{copy({ key: "ui.sure.label" })}</span>
      {OPTIONS.map((o) => (
        <button key={o} type="button" className={value === o ? "jv-btn sec on" : "jv-btn sec"} aria-pressed={value === o} onClick={() => onPick(value === o ? null : o)} data-testid={`jv-sure-${o}`}>
          {copy({ key: `ui.sure.${o}` })}
        </button>
      ))}
    </div>
  );
}

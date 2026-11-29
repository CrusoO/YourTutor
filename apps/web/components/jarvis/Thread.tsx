"use client";

import { copy } from "@/lib/jarvis/copy";
import type { BeatChip, Say } from "@/lib/jarvis/types";

function Face() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <circle cx="11" cy="14" r="1.8" fill="currentColor" />
      <circle cx="21" cy="14" r="1.8" fill="currentColor" />
      <path d="M10 19 Q16 25 22 19" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** What the learner typed, shown back to them. It lives in this component's props only. */
export function YouBubble({ text }: { text: string }) {
  return (
    <div className="jv-bubble" data-testid="jv-you">
      <b>{copy({ key: "ui.you" })}</b>
      <p>{text}</p>
    </div>
  );
}

/** Brownie's line. The live region always carries the text; Captions only decides whether it is also drawn on screen. */
export function BrownieLine({ line, captions }: { line: Say | null; captions: boolean }) {
  const text = line ? copy(line) : "";
  return (
    <div className="jv-say">
      <div className="jv-av" aria-hidden="true">
        <Face />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="jv-sr">{copy({ key: "ui.brownie" })}</div>
        <p className="jv-line" aria-live="polite" data-testid="jv-line" style={captions ? undefined : { visibility: "hidden" }}>
          {text}
        </p>
      </div>
    </div>
  );
}

export function Chips({ chips }: { chips: BeatChip[] }) {
  if (!chips.length) return null;
  return (
    <ul className="jv-chips" style={{ listStyle: "none", margin: 0 }} data-testid="jv-chips">
      {chips.map((c, i) => (
        <li key={i} className={`jv-chip${c.rule ? " rule" : ""}`}>
          {copy(c.say)}
        </li>
      ))}
    </ul>
  );
}

"use client";

import { copy } from "@/lib/jarvis/copy";
import type { Lesson } from "@/lib/jarvis/types";
import type { Phase } from "@/lib/jarvis/session-types";

/** Four calm stages shown as chips in the header while a lesson runs (Guess, Watch, Try it, Wrap up). Only the stages this lesson has appear. */
const STAGES: Array<{ id: string; kinds: string[]; phases: Phase[] }> = [
  { id: "guess", kinds: ["predict", "test"], phases: ["predict", "test"] },
  { id: "watch", kinds: ["reveal"], phases: ["reveal"] },
  { id: "try", kinds: ["attempt", "explore"], phases: ["attempt", "explore"] },
  { id: "wrap", kinds: ["recap"], phases: ["recap", "done"] },
];

export default function ProgressTrack({ lesson, phase }: { lesson: Lesson; phase: Phase }) {
  const present = STAGES.filter((s) => lesson.steps.some((st) => s.kinds.includes(st.kind)));
  if (present.length < 2) return null;
  const current = present.findIndex((s) => s.phases.includes(phase));
  return (
    <ol className="jv-track" aria-label={copy({ key: "ui.track.label" })} data-testid="jv-track">
      {present.map((s, i) => (
        <li key={s.id} className={i < current || phase === "done" ? "done" : i === current ? "now" : ""} aria-current={i === current && phase !== "done" ? "step" : undefined}>
          <span>{copy({ key: `ui.track.${s.id}` })}</span>
          {i < current || phase === "done" ? (
            <>
              <span className="jv-tick" aria-hidden="true">{" ✓"}</span>
              <span className="jv-sr"> {copy({ key: "ui.track.done" })}</span>
            </>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

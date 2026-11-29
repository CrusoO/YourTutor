"use client";

import { useState } from "react";
import { copy } from "@/lib/jarvis/copy";
import { MISCONCEPTIONS, SKILLS } from "@/lib/jarvis/diagnosis/registry";
import type { LearnerState } from "@/lib/jarvis/types";

function humanise(id: string): string {
  return (id.split(".").pop() ?? id).toLowerCase().replace(/_/g, " ");
}
function skillName(id: string): string {
  const s = SKILLS[id];
  const text = s ? copy(s) : "";
  return text && text !== s?.key ? text : humanise(id);
}
function mistakeName(id: string): string {
  const m = MISCONCEPTIONS[id];
  const text = m ? copy(m.say) : "";
  return text && text !== m?.say.key ? text : humanise(id);
}
function level(p: number): string {
  return copy({ key: p < 0.4 ? "ui.level.new" : p < 0.75 ? "ui.level.growing" : "ui.level.strong" });
}

/** What the device remembers: skill scores and mistake types only. One button forgets all of it. */
export default function LearnerPanel({ state, onForget }: { state: LearnerState; onForget: () => void }) {
  const [said, setSaid] = useState(false);
  const skills = Object.entries(state.skills);
  const mistakes = Object.entries(state.mistakes).filter(([, n]) => n > 0);
  const empty = skills.length === 0 && mistakes.length === 0 && state.lessons === 0;
  return (
    <details data-testid="jv-learner">
      <summary>{copy({ key: "ui.learner.title" })}</summary>
      <p>{copy({ key: "ui.learner.intro" })}</p>
      {empty ? <p>{copy({ key: "ui.learner.empty" })}</p> : null}
      {skills.length ? (
        <>
          <h3>{copy({ key: "ui.learner.skills" })}</h3>
          {skills.map(([id, s]) => (
            <div className="jv-skill" key={id}>
              <span>{skillName(id)}</span>
              <span>{level(s.p)}</span>
              <div className="jv-meter" aria-hidden="true">
                <i style={{ width: `${Math.round(s.p * 100)}%` }} />
              </div>
            </div>
          ))}
        </>
      ) : null}
      {mistakes.length ? (
        <>
          <h3>{copy({ key: "ui.learner.mistakes" })}</h3>
          <ul>
            {mistakes.map(([id, n]) => (
              <li key={id}>
                {mistakeName(id)} ({copy({ key: "ui.learner.mistakes.count", params: { n } })})
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {state.lessons > 0 ? <p>{copy({ key: "ui.learner.lessons", params: { n: state.lessons } })}</p> : null}
      <button
        type="button"
        className="jv-btn"
        onClick={() => {
          onForget();
          setSaid(true);
        }}
      >
        {copy({ key: "ui.learner.forget" })}
      </button>
      <p role="status" className="jv-note" style={{ padding: "8px 0 0" }}>
        {said ? copy({ key: "ui.learner.forgotten" }) : ""}
      </p>
    </details>
  );
}

"use client";

import { copy } from "@/lib/jarvis/copy";
import type { Solution } from "@/lib/jarvis/types";

/** "Show me in words": the solution steps and the checks the code ran. Opt in; closed by default. */
export default function WordsPanel({ solution }: { solution: Solution }) {
  return (
    <details data-testid="jv-words">
      <summary>{copy({ key: "ui.words.title" })}</summary>
      <h3>{copy({ key: "ui.words.steps" })}</h3>
      <ol>
        {solution.steps.map((s, i) => (
          <li key={i}>
            {copy(s.say)}
            {s.math ? (
              <>
                {" "}
                <code>{s.math}</code>
              </>
            ) : null}
          </li>
        ))}
      </ol>
      {solution.answers.length ? (
        <>
          <h3>{copy({ key: "ui.words.answer" })}</h3>
          <ul>
            {solution.answers.map((a, i) => (
              <li key={i}>
                <strong>{a.shown}</strong>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {solution.checks.length ? (
        <>
          <h3>{copy({ key: "ui.words.checks" })}</h3>
          <ul>
            {solution.checks.map((c) => (
              <li key={c.id}>
                {c.detail} ({copy({ key: c.ok ? "ui.words.pass" : "ui.words.fail" })})
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p>{solution.note ? copy(solution.note) : copy({ key: solution.verified ? "ui.words.verified" : "ui.words.unverified" })}</p>
    </details>
  );
}

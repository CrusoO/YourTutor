"use client";

import { copy } from "@/lib/jarvis/copy";

/** Example problems on the blank screen: a tap sends one, so nobody stares at an empty box. Each is a real problem the tutor can work. */
const STARTERS = ["mirror", "lens", "speed", "force", "equation"] as const;

export default function Starters({ onPick, onProbe, onLevel }: { onPick: (text: string) => void; onProbe?: () => void; onLevel?: () => void }) {
  return (
    <section className="jv-starters" aria-label={copy({ key: "ui.starters.label" })} data-testid="jv-starters">
      <p className="jv-starters-h">{copy({ key: "ui.starters.title" })}</p>
      <ul>
        {STARTERS.map((id) => (
          <li key={id}>
            <button type="button" className="jv-starter" onClick={() => onPick(copy({ key: `ui.starter.${id}.text` }))}>
              <span className="jv-starter-tag">{copy({ key: `ui.starter.${id}.tag` })}</span>
              <span className="jv-starter-q">{copy({ key: `ui.starter.${id}.title` })}</span>
            </button>
          </li>
        ))}
        {onLevel ? (
          <li>
            <button type="button" className="jv-starter" onClick={onLevel} data-testid="jv-starter-level">
              <span className="jv-starter-tag">{copy({ key: "ui.starters.level.tag" })}</span>
              <span className="jv-starter-q">{copy({ key: "ui.starters.level" })}</span>
            </button>
          </li>
        ) : null}
        {onProbe ? (
          <li>
            <button type="button" className="jv-starter" onClick={onProbe} data-testid="jv-starter-probe">
              <span className="jv-starter-tag">{copy({ key: "ui.card.probe.tag" })}</span>
              <span className="jv-starter-q">{copy({ key: "ui.starters.probe" })}</span>
            </button>
          </li>
        ) : null}
      </ul>
    </section>
  );
}

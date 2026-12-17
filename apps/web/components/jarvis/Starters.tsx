"use client";

import { copy } from "@/lib/jarvis/copy";

/** Example problems on the blank screen: a tap sends one, so nobody stares at an empty box. Each is a real problem the tutor can work. */
const STARTERS = ["mirror", "lens", "speed", "force", "equation"] as const;

export default function Starters({ onPick, onProbe }: { onPick: (text: string) => void; onProbe?: () => void }) {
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

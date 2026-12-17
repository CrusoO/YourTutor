"use client";

import { copy } from "@/lib/jarvis/copy";

/**
 * Three ways to start, as cards (the layout idea comes from a design mock; the content is ours). Each is a real action, not a
 * statistic: nothing here is invented about the learner. A card that cannot work right now (no microphone) is simply left out.
 */
export interface HomeCardsProps {
  onAsk: (text: string) => void;
  /** A short check of what the learner already knows (Class 10 light). Left out when not given. */
  onProbe?: () => void;
  /** The three doors, shown in place of the three cards when given. `due` is how many check-ins are waiting on this device. */
  doors?: { due: number; onStuck: () => void; onLearn: () => void; onCheckins: () => void };
  /** What Brownie was allowed to keep on this device. Shown in full, each note can be deleted. */
  notebook?: { items: { gap: string; text: string; /** With the spaced re-checks: checks passed (0 to 3) and a line saying when the next one is. */ step?: number; when?: string }[]; sorted?: { gap: string; text: string }[]; onCheck: () => void; onForget: (gap: string) => void; onForgetAll: () => void } | null;
}

function Icon({ name }: { name: "mic" | "cube" | "pencil" }) {
  const common = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, focusable: false };
  if (name === "mic")
    return (
      <svg {...common}>
        <rect x="9" y="3" width="6" height="11" rx="3" />
        <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      </svg>
    );
  if (name === "cube")
    return (
      <svg {...common}>
        <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Zm0 9 8-4.5M12 12 4 7.5M12 12v9" />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" />
    </svg>
  );
}

export default function HomeCards({ onAsk, onProbe, doors, notebook }: HomeCardsProps) {
  const notes = notebook && (notebook.items.length || notebook.sorted?.length) ? (
    <div className="jv-notebook" data-testid="jv-notebook">
      <h3>{copy({ key: "ui.notebook.title" })}</h3>
      <p>{copy({ key: "ui.notebook.sub" })}</p>
      <div className="jv-notes">
        {notebook.items.map((n) => (
          <div className="jv-note" key={n.gap}>
            <span className="jv-note-t">
              {n.text}
              {n.step !== undefined ? (
                <span className="jv-note-prog" data-testid="jv-note-progress">
                  <span className="jv-dots" role="img" aria-label={copy({ key: "ui.map.steps", params: { n: n.step } })}>
                    {[0, 1, 2].map((i) => (
                      <span key={i} className={i < n.step! ? "jv-dot on" : "jv-dot"} />
                    ))}
                  </span>
                  <span className="jv-note-when">{n.when}</span>
                </span>
              ) : null}
            </span>
            <button type="button" className="jv-btn sec" onClick={() => notebook.onForget(n.gap)} aria-label={copy({ key: "ui.notebook.forget" }) + ": " + n.text}>
              {copy({ key: "ui.notebook.forget" })}
            </button>
          </div>
        ))}
      </div>
      {notebook.sorted?.length ? (
        <div className="jv-sorted" data-testid="jv-sorted">
          <h4>{copy({ key: "ui.map.sorted.title" })}</h4>
          <ul>
            {notebook.sorted.map((n) => (
              <li key={n.gap}>
                <span aria-hidden="true">&#10003; </span>
                {n.text}
                <span className="jv-sr"> ({copy({ key: "ui.map.sorted" })})</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="jv-acts">
        <button type="button" className="jv-btn pri" onClick={notebook.onCheck} data-testid="jv-notebook-check">
          {copy({ key: "ui.notebook.check" })}
        </button>
        <button type="button" className="jv-btn sec" onClick={notebook.onForgetAll} data-testid="jv-notebook-clear">
          {copy({ key: "ui.notebook.clear" })}
        </button>
      </div>
    </div>
  ) : null;
  if (doors)
    return (
      <section className="jv-cards jv-doors" aria-label={copy({ key: "ui.doors.label" })} data-testid="jv-doors">
        <ul>
          <li>
            <button type="button" className="jv-card" onClick={doors.onStuck} data-testid="jv-door-stuck">
              <span className="jv-card-ic">
                <Icon name="pencil" />
              </span>
              <span className="jv-card-tag">{copy({ key: "ui.door.stuck.tag" })}</span>
              <span className="jv-card-t">{copy({ key: "ui.door.stuck.title" })}</span>
            </button>
          </li>
          <li>
            <button type="button" className="jv-card" onClick={doors.onLearn} data-testid="jv-door-learn">
              <span className="jv-card-ic">
                <Icon name="cube" />
              </span>
              <span className="jv-card-tag">{copy({ key: "ui.door.learn.tag" })}</span>
              <span className="jv-card-t">{copy({ key: "ui.door.learn.title" })}</span>
            </button>
          </li>
          <li>
            <button type="button" className="jv-card" onClick={doors.onCheckins} data-testid="jv-door-checkins">
              <span className="jv-card-ic">
                <Icon name="mic" />
              </span>
              <span className="jv-card-tag">{copy({ key: "ui.door.check.tag" })}</span>
              <span className="jv-card-t">{copy({ key: "ui.door.check.title" })}</span>
              {doors.due > 0 ? (
                <span className="jv-door-n" data-testid="jv-door-count">
                  {copy({ key: "ui.door.check.count", params: { n: doors.due } })}
                </span>
              ) : null}
            </button>
          </li>
        </ul>
        {notes}
      </section>
    );
  return (
    <section className="jv-cards" aria-label={copy({ key: "ui.cards.label" })} data-testid="jv-cards">
      <ul>
        <li>
          <button type="button" className="jv-card" onClick={() => onAsk(copy({ key: "ui.card.pic.text" }))} data-testid="jv-card-pic">
            <span className="jv-card-ic">
              <Icon name="cube" />
            </span>
            <span className="jv-card-tag">{copy({ key: "ui.card.pic.tag" })}</span>
            <span className="jv-card-t">{copy({ key: "ui.card.pic.title" })}</span>
          </button>
        </li>
        <li>
          <button type="button" className="jv-card" onClick={() => onAsk(copy({ key: "ui.starter.mirror.text" }))} data-testid="jv-card-problem">
            <span className="jv-card-ic">
              <Icon name="pencil" />
            </span>
            <span className="jv-card-tag">{copy({ key: "ui.card.prob.tag" })}</span>
            <span className="jv-card-t">{copy({ key: "ui.card.prob.title" })}</span>
          </button>
        </li>
        {onProbe ? (
          <li>
            <button type="button" className="jv-card" onClick={onProbe} data-testid="jv-card-probe">
              <span className="jv-card-ic">
                <Icon name="pencil" />
              </span>
              <span className="jv-card-tag">{copy({ key: "ui.card.probe.tag" })}</span>
              <span className="jv-card-t">{copy({ key: "ui.card.probe.title" })}</span>
            </button>
          </li>
        ) : null}
      </ul>
      {notes}
    </section>
  );
}

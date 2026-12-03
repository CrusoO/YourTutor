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
  /** What Brownie was allowed to keep on this device. Shown in full, each note can be deleted. */
  notebook?: { items: { gap: string; text: string }[]; onCheck: () => void; onForget: (gap: string) => void; onForgetAll: () => void } | null;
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

export default function HomeCards({ onAsk, onProbe, notebook }: HomeCardsProps) {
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
      {notebook && notebook.items.length ? (
        <div className="jv-notebook" data-testid="jv-notebook">
          <h3>{copy({ key: "ui.notebook.title" })}</h3>
          <p>{copy({ key: "ui.notebook.sub" })}</p>
          <div className="jv-notes">
            {notebook.items.map((n) => (
              <div className="jv-note" key={n.gap}>
                <span>{n.text}</span>
                <button type="button" className="jv-btn sec" onClick={() => notebook.onForget(n.gap)} aria-label={copy({ key: "ui.notebook.forget" }) + ": " + n.text}>
                  {copy({ key: "ui.notebook.forget" })}
                </button>
              </div>
            ))}
          </div>
          <div className="jv-acts">
            <button type="button" className="jv-btn pri" onClick={notebook.onCheck} data-testid="jv-notebook-check">
              {copy({ key: "ui.notebook.check" })}
            </button>
            <button type="button" className="jv-btn sec" onClick={notebook.onForgetAll} data-testid="jv-notebook-clear">
              {copy({ key: "ui.notebook.clear" })}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

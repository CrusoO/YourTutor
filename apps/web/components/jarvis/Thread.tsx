"use client";

import Link from "next/link";
import { copy } from "@/lib/jarvis/copy";
import type { BeatChip } from "@/lib/jarvis/types";

export interface Msg {
  id: number;
  who: "you" | "brownie" | "echo";
  text: string;
  /** Small print under the bubble (the AI label, the privacy notice). */
  note?: string;
  link?: { href: string; label: string };
  /** "How I read it" lines, shown as a folded list inside the bubble. */
  notes?: string[];
}

function Face() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <circle cx="11" cy="14" r="1.8" fill="currentColor" />
      <circle cx="21" cy="14" r="1.8" fill="currentColor" />
      <path d="M10 19 Q16 25 22 19" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Avatar() {
  return (
    <div className="jv-av" aria-hidden="true">
      <Face />
    </div>
  );
}

/** The whole conversation, oldest first. It is a log, so a screen reader hears each new line once. Quick replies sit outside it. */
export function Thread({ msgs, thinking }: { msgs: Msg[]; thinking: string | null }) {
  let lastBrownie = -1;
  msgs.forEach((m, i) => {
    if (m.who === "brownie") lastBrownie = i;
  });
  return (
    <div className="jv-thread" role="log" aria-live="polite" aria-relevant="additions" aria-label={copy({ key: "ui.thread.label" })} data-testid="jv-thread">
      {msgs.map((m, i) => {
        if (m.who === "echo") {
          return (
            <p key={m.id} className="jv-echo jv-pop" data-testid="jv-echo">
              {m.text}
            </p>
          );
        }
        if (m.who === "you") {
          return (
            <div key={m.id} className="jv-msg you jv-pop">
              <div className="jv-bub you" data-testid="jv-you">
                <span className="jv-sr">{copy({ key: "ui.you" })}: </span>
                <p>{m.text}</p>
              </div>
            </div>
          );
        }
        const first = msgs[i - 1]?.who !== "brownie";
        return (
          <div key={m.id} className={`jv-msg brownie jv-pop${first ? "" : " cont"}`}>
            {first ? <Avatar /> : <span className="jv-av-gap" aria-hidden="true" />}
            <div className="jv-mbody">
              {first ? <span className="jv-sr">{copy({ key: "ui.brownie" })}</span> : null}
              <div className="jv-bub brownie">
                <p className="jv-line" data-testid={i === lastBrownie ? "jv-line" : undefined}>
                  {m.text}
                </p>
                {m.notes?.length ? (
                  <details className="jv-fold">
                    <summary>{copy({ key: "ui.confirm.notes" })}</summary>
                    <ul>
                      {m.notes.map((n, k) => (
                        <li key={k}>{n}</li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </div>
              {m.note ? <p className="jv-mnote">{m.note}</p> : null}
              {m.link ? (
                <p className="jv-mnote">
                  <Link href={m.link.href}>{m.link.label}</Link>
                </p>
              ) : null}
            </div>
          </div>
        );
      })}
      {thinking ? (
        <div className="jv-msg brownie cont" data-testid="jv-thinking">
          {msgs[msgs.length - 1]?.who === "brownie" ? <span className="jv-av-gap" aria-hidden="true" /> : <Avatar />}
          <div className="jv-mbody">
            <div className="jv-bub brownie jv-dots">
              <span className="jv-sr">{thinking}</span>
              <span aria-hidden="true" className="jv-dot" />
              <span aria-hidden="true" className="jv-dot" />
              <span aria-hidden="true" className="jv-dot" />
              <span aria-hidden="true" className="jv-think">
                {thinking}
              </span>
            </div>
          </div>
        </div>
      ) : null}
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

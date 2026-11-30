"use client";

import Link from "next/link";
import { copy } from "@/lib/jarvis/copy";
import type { BeatChip } from "@/lib/jarvis/types";
import type { Emotion } from "@/lib/jarvis/ui/emotion";
import BrownieFace from "./BrownieFace";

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

/** The whole conversation, oldest first. It is a log, so a screen reader hears each new line once. Quick replies sit outside it.
 * Brownie's newest line is the big card with the avatar peeking over it; earlier lines are quiet history above it. */
export function Thread({ msgs, thinking, emotion = "neutral" }: { msgs: Msg[]; thinking: string | null; emotion?: Emotion }) {
  const first = msgs.length === 1; // the very first hello comes with a wave
  let lastBrownie = -1;
  msgs.forEach((m, i) => {
    if (m.who === "brownie") lastBrownie = i;
  });
  const heroIndex = !thinking && lastBrownie === msgs.length - 1 ? lastBrownie : -1;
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
        const hero = i === heroIndex;
        const body = (
          <>
            <span className="jv-sr">{copy({ key: "ui.brownie" })}</span>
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
            {m.note ? <p className="jv-mnote">{m.note}</p> : null}
            {m.link ? (
              <p className="jv-mnote">
                <Link href={m.link.href}>{m.link.label}</Link>
              </p>
            ) : null}
          </>
        );
        if (!hero) {
          return (
            <div key={m.id} className="jv-msg brownie old">
              {body}
            </div>
          );
        }
        return (
          <div key={m.id} className="jv-hero jv-pop">
            <BrownieFace emotion={emotion} wave={first} />
            <div className="jv-card2">
              <p className="jv-who">{copy({ key: "ui.brownie" })}</p>
              <div className="jv-herotext">{body}</div>
            </div>
          </div>
        );
      })}
      {thinking ? (
        <div className="jv-hero" data-testid="jv-thinking">
          <BrownieFace emotion="thinking" />
          <div className="jv-card2">
            <p className="jv-who">{copy({ key: "ui.brownie" })}</p>
            <div className="jv-dots">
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

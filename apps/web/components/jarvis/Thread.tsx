"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { copy } from "@/lib/jarvis/copy";
import BrownieFace from "./BrownieFace";
import type { BeatChip } from "@/lib/jarvis/types";
import type { Emotion } from "@/lib/jarvis/ui/emotion";

export interface Msg {
  id: number;
  who: "you" | "brownie" | "echo";
  text: string;
  /** Small print under the bubble (the AI label, the privacy notice). */
  note?: string;
  link?: { href: string; label: string };
  /** "How I read it" lines, shown as a folded list inside the bubble. */
  notes?: string[];
  /** Shown at once, not word by word: a safety reply is never made to wait. */
  instant?: boolean;
  /** Support lines under a safety message (names and numbers only). */
  helplines?: { id: string; name: string; number: string; hours: string | null }[];
  /** The reply's separate sentences, and how many of them have been reached by the voice so far. With these, the text appears as it is
   *  spoken, sentence by sentence, so what is on screen and what is heard stay together. Without them, the whole text is shown. */
  lines?: string[];
  reveal?: number;
  /** How many of those sentences the voice has started. If the learner interrupts, the rest were only on screen. */
  heard?: number;
}

/**
 * Brownie's message as the model should remember it. If the learner cut her off, the history says where, so she does not carry on as if
 * the learner had heard it all (they can still read the rest on screen, so nothing is removed). A message that was heard to the end, or
 * that had no voice, is just its text.
 */
export function historyText(m: Msg): string {
  if (!m.lines || m.heard === undefined || m.heard >= m.lines.length) return m.text;
  const k = Math.max(0, m.heard);
  return [m.lines.slice(0, k).join(" "), "[the learner interrupted here]", m.lines.slice(k).join(" ")].filter(Boolean).join(" ");
}

/** The text of a message as it should be shown now. */
export function shownText(m: Msg): string {
  return m.lines && m.reveal !== undefined ? m.lines.slice(0, Math.max(1, m.reveal)).join(" ") : m.text;
}

/** The whole conversation, oldest first. It is a log, so a screen reader hears each new line once. Quick replies sit outside it.
 * Brownie's newest line is the big card with the avatar peeking over it; earlier lines are quiet history above it. */
/** A word the picture shows, and the colour of its part, so the text and the picture can be matched by eye. */
export interface Term {
  word: string;
  color: string;
}

const norm = (w: string): string => w.toLowerCase().replace(/s$/, "");

/** The text with each part name wrapped in a mark of that part's colour. With no terms it is the plain string, so nothing else changes. */
function withTerms(text: string, terms?: Term[]): ReactNode {
  if (!terms?.length) return text;
  const colours = new Map<string, string>();
  for (const t of terms) {
    for (const w of [t.word, ...t.word.split(/\s+/).filter((x) => x.length > 4)]) if (!colours.has(norm(w))) colours.set(norm(w), t.color);
  }
  const keys = [...colours.keys()].sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!keys.length) return text;
  const re = new RegExp("\\b(" + keys.join("|") + ")s?\\b", "gi");
  const parts = text.split(re);
  if (parts.length === 1) return text;
  // split with one capture group: odd entries are the matched key, so the original word is read back from the text
  const out: ReactNode[] = [];
  let pos = 0;
  parts.forEach((part, i) => {
    if (i % 2 === 0) {
      out.push(part);
      pos += part.length;
    } else {
      const word = text.slice(pos).match(new RegExp("^" + part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "s?", "i"))?.[0] ?? part;
      out.push(
        <mark key={i} className="jv-term" style={{ ["--pin-c" as string]: colours.get(norm(part)) }}>
          {word}
        </mark>,
      );
      pos += word.length;
    }
  });
  return out;
}

/** About the pace of Brownie's voice, in words a second. The text is on screen in full for a screen reader; only the look is paced. */
const WORDS_PER_SECOND = 2.7;

/**
 * Brownie's newest line, shown word by word as it is spoken so the words and the voice stay together. Off (the whole line at once) when
 * no voice is on, when the learner stops the voice, and for people who ask for less motion. The unseen words still take their space, so
 * the card grows as the words arrive.
 */
function StreamLine({ text, on, speaking, testId, terms }: { text: string; on: boolean; speaking: boolean; testId?: string; terms?: Term[] }) {
  const parts = text.split(/(\s+)/);
  const total = parts.filter((p) => p && !/^\s+$/.test(p)).length;
  const [n, setN] = useState(on ? 0 : total);
  const prev = useRef(text);
  const heard = useRef(false);
  useEffect(() => {
    if (!on) {
      setN(total);
      return;
    }
    if (!text.startsWith(prev.current)) {
      setN(0);
      heard.current = false;
    }
    prev.current = text;
    const id = setInterval(() => setN((x) => (x >= total ? x : x + 1)), 1000 / WORDS_PER_SECOND);
    return () => clearInterval(id);
  }, [text, on, total]);
  useEffect(() => {
    if (speaking) heard.current = true;
    else if (heard.current) setN(total); // the voice stopped (finished, or the learner pressed Stop): show it all
  }, [speaking, total]);
  if (!on || n >= total) {
    return (
      <p className="jv-line" data-testid={testId}>
        {withTerms(text, terms)}
      </p>
    );
  }
  let seen = 0;
  let shown = "";
  for (const part of parts) {
    const word = part && !/^\s+$/.test(part);
    if (word) seen += 1;
    if (seen <= n) shown += part;
  }
  // the whole line is in the screen-reader copy once; the visible words are hidden from it so nothing is read twice
  return (
    <p className="jv-line" data-testid={testId}>
      <span className="jv-sr">{text}</span>
      <span aria-hidden="true">{shown}</span>
    </p>
  );
}

/** "You chose: Between F and 2F" as a label and a success chip. The words are the same, so a screen reader hears the same line. */
function EchoChip({ text }: { text: string }) {
  const at = text.indexOf(": ");
  return (
    <p className="jv-echo jv-pop" data-testid="jv-echo">
      {at > 0 ? (
        <>
          {text.slice(0, at + 2)}
          <span className="jv-chip-ok">{text.slice(at + 2)}</span>
        </>
      ) : (
        text
      )}
    </p>
  );
}

export function Thread({ msgs, thinking, emotion = "neutral", stream, terms }: { msgs: Msg[]; thinking: string | null; emotion?: Emotion; stream?: { on: boolean; speaking: boolean }; terms?: Term[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(0); // how far down the history is scrolled, 0 to 1, for the small indicator
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // a scrollbar shows only when there is something to scroll to; CSS hides it otherwise
    const check = () => {
      el.setAttribute("data-overflow", el.scrollHeight > el.clientHeight + 2 ? "1" : "0");
      const room = el.scrollHeight - el.clientHeight;
      setPos(room > 0 ? el.scrollTop / room : 0);
    };
    check();
    el.addEventListener("scroll", check, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(check) : null;
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      el.removeEventListener("scroll", check);
    };
  }, [msgs.length, thinking]);
  // The thread is its own scroll box: it follows the newest message, and keeps following while that message grows (words
  // streaming in) unless the learner has scrolled up to read earlier lines.
  const stick = useRef(true);
  useEffect(() => {
    stick.current = true; // a new message (or the thinking dots) always brings the learner back to the end
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length, thinking]);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    const mo = typeof MutationObserver !== "undefined" ? new MutationObserver(() => stick.current && (el.scrollTop = el.scrollHeight)) : null;
    mo?.observe(el, { childList: true, subtree: true, characterData: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      mo?.disconnect();
    };
  }, []);
  let lastBrownie = -1;
  msgs.forEach((m, i) => {
    if (m.who === "brownie") lastBrownie = i;
  });
  // One box per explanation: Brownie's lines between two inputs of the learner are the paragraphs of one box.
  type Turn = { kind: "echo"; m: Msg } | { kind: "you"; m: Msg } | { kind: "brownie"; items: Array<{ m: Msg; i: number }> };
  const turns: Turn[] = [];
  msgs.forEach((m, i) => {
    const last = turns[turns.length - 1];
    if (m.who === "brownie") {
      if (last?.kind === "brownie") last.items.push({ m, i });
      else turns.push({ kind: "brownie", items: [{ m, i }] });
    } else if (m.who === "echo") turns.push({ kind: "echo", m });
    else turns.push({ kind: "you", m });
  });
  const heroTurn = !thinking && turns[turns.length - 1]?.kind === "brownie" ? turns.length - 1 : -1;
  return (
    <div className="jv-thread-wrap">
      <span className="jv-sbar" aria-hidden="true" style={{ ["--pos" as string]: String(pos) }}>
        <i />
      </span>
    <div ref={scroller} data-overflow="0" className="jv-thread" role="log" aria-live="polite" aria-relevant="additions" aria-label={copy({ key: "ui.thread.label" })} data-testid="jv-thread">
      {turns.map((turn, ti) => {
        if (turn.kind === "echo") {
          return (
            <EchoChip key={turn.m.id} text={turn.m.text} />
          );
        }
        if (turn.kind === "you") {
          return (
            <div key={turn.m.id} className="jv-msg you jv-pop">
              <div className="jv-bub you" data-testid="jv-you">
                <span className="jv-sr">{copy({ key: "ui.you" })}: </span>
                <p>{turn.m.text}</p>
              </div>
            </div>
          );
        }
        const hero = ti === heroTurn;
        const bodies = turn.items.map(({ m, i }) => (
          <div key={m.id} className="jv-para">
            <span className="jv-sr">{copy({ key: "ui.brownie" })}</span>
            {hero && stream && i === lastBrownie ? (
              <StreamLine text={shownText(m)} on={stream.on && !m.instant} speaking={stream.speaking} testId="jv-line" terms={terms} />
            ) : (
              <p className="jv-line" data-testid={i === lastBrownie ? "jv-line" : undefined}>
                {withTerms(shownText(m), terms)}
              </p>
            )}
            {m.helplines?.length ? (
              <ul className="jv-lines" data-testid="helplines">
                {m.helplines.map((h) => (
                  <li key={h.id}>
                    <a href={`tel:${h.number.replace(/[^\d+]/g, "")}`}>
                      {h.name} {h.number}
                    </a>
                    {h.hours ? <span> · {h.hours}</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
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
            {m.link ? (
              <p className="jv-mnote">
                <Link href={m.link.href}>{m.link.label}</Link>
              </p>
            ) : null}
          </div>
        ));
        const notes = turn.items.map(({ m }) => m.note).filter((n): n is string => !!n);
        const noteEls = notes.length ? (
          <div className="jv-notes">
            {notes.map((n, k) => (
              <p key={k} className="jv-mnote jv-provnote">
                {n}
              </p>
            ))}
          </div>
        ) : null;
        if (!hero) {
          return (
            <div key={turn.items[0]!.m.id} className="jv-hero old">
              <BrownieFace emotion="happy" layer="mini" />
              <div className="jv-col">
                <div className="jv-msg brownie old">{bodies}</div>
                {noteEls}
              </div>
            </div>
          );
        }
        return (
          <div key={turn.items[0]!.m.id} className="jv-hero jv-pop">
            <BrownieFace emotion={emotion === "neutral" ? "happy" : emotion} layer="mini" />
            <div className="jv-col">
              <div className="jv-card2">
                <p className="jv-who">{copy({ key: "ui.brownie" })}</p>
                <div className="jv-herotext">{bodies}</div>
              </div>
              {noteEls}
            </div>
          </div>
        );
      })}
      {thinking ? (
        <div className="jv-hero" data-testid="jv-thinking">
          <BrownieFace emotion="thinking" layer="mini" />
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

"use client";

import { useEffect, useRef, useState } from "react";
import { copy } from "@/lib/jarvis/copy";

/**
 * The slim header: the title, and one small "More" menu holding everything that is not part of the conversation itself.
 * The voice-reply switch is only passed in when the voice switch is on, so with voice off nothing about sound is rendered.
 */
export default function HeaderMenu({
  tutorOn,
  onTutor,
  voice,
  onVoice,
  onNew,
  words,
  onWords,
  learner,
  onLearner,
}: {
  tutorOn: boolean;
  onTutor: (next: boolean) => void;
  /** Null hides the item (voice switched off, or the browser cannot speak). */
  voice: { on: boolean } | null;
  onVoice: (next: boolean) => void;
  onNew: () => void;
  /** The steps in words and the profile are hidden until asked for; null hides the item. */
  words: { on: boolean } | null;
  onWords: (next: boolean) => void;
  learner: { on: boolean } | null;
  onLearner: (next: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  return (
    <div
      className="jv-menu"
      ref={wrap}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button ref={button} type="button" className="jv-more" aria-haspopup="true" aria-expanded={open} aria-controls="jv-menu-panel" onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
          <circle cx="5" cy="12" r="2" fill="currentColor" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
          <circle cx="19" cy="12" r="2" fill="currentColor" />
        </svg>
        <span className="jv-sr">{copy({ key: "ui.menu.button" })}</span>
      </button>
      {open ? (
        <div id="jv-menu-panel" className="jv-panel" role="group" aria-label={copy({ key: "ui.menu.label" })} data-testid="jv-menu">
          {tutorOn ? (
            <button
              type="button"
              className="jv-item"
              onClick={() => {
                setOpen(false);
                onNew();
              }}
            >
              {copy({ key: "ui.menu.new" })}
            </button>
          ) : null}
          {tutorOn && voice ? (
            <label className="jv-switch jv-item">
              <input type="checkbox" className="jv-sw" checked={voice.on} onChange={(e) => onVoice(e.target.checked)} />
              {copy({ key: "ui.menu.voice" })}
            </label>
          ) : null}
          {tutorOn && words ? (
            <label className="jv-switch jv-item">
              <input type="checkbox" className="jv-sw" checked={words.on} onChange={(e) => onWords(e.target.checked)} />
              {copy({ key: "ui.menu.words" })}
            </label>
          ) : null}
          {tutorOn && learner ? (
            <label className="jv-switch jv-item">
              <input type="checkbox" className="jv-sw" checked={learner.on} onChange={(e) => onLearner(e.target.checked)} />
              {copy({ key: "ui.menu.learner" })}
            </label>
          ) : null}
          <label className="jv-switch jv-item">
            <input type="checkbox" className="jv-sw" checked={tutorOn} onChange={(e) => onTutor(e.target.checked)} />
            {copy({ key: "ui.switch.label" })}
          </label>
        </div>
      ) : null}
    </div>
  );
}

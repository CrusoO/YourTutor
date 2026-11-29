"use client";

import { forwardRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { copy } from "@/lib/jarvis/copy";
import MicButton from "./MicButton";

export type ComposerMode = "problem" | "missing" | "attempt";

/** One text box for the three things the learner types: a problem, a missing number, or an answer. Text stays in memory here. */
const Composer = forwardRef<HTMLTextAreaElement, { mode: ComposerMode; unit?: string; error?: string | null; lang: string; onSubmit: (text: string) => void }>(
  function Composer({ mode, unit, error, lang, onSubmit }, ref) {
    const [text, setText] = useState("");
    const labelKey = mode === "problem" ? "ui.composer.label" : mode === "attempt" ? "ui.attempt.label" : "ui.composer.missing.label";
    const phKey = mode === "problem" ? "ui.composer.placeholder" : mode === "attempt" ? "ui.attempt.placeholder" : "ui.composer.missing.placeholder";
    const btnKey = mode === "problem" ? "ui.composer.send" : mode === "attempt" ? "ui.attempt.send" : "ui.composer.send";

    function send(e?: FormEvent) {
      e?.preventDefault();
      if (!text.trim()) return;
      onSubmit(text);
      setText("");
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault(); // stops the Enter from also pressing the button that takes focus next
        send();
      }
    }
    return (
      <form onSubmit={send} data-testid="jv-composer">
        <div className="jv-comp">
          <label className="jv-sr" htmlFor="jv-input">
            {copy({ key: labelKey, params: { unit: unit ?? "" } })}
          </label>
          <textarea
            id="jv-input"
            ref={ref}
            rows={mode === "problem" ? 2 : 1}
            value={text}
            placeholder={copy({ key: phKey })}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            aria-describedby={error ? "jv-err" : undefined}
            autoComplete="off"
          />
          {mode === "problem" ? <MicButton lang={lang} onTranscript={(t) => setText((cur) => (cur ? `${cur} ${t}` : t))} /> : null}
          <button type="submit" className="jv-btn pri">
            {copy({ key: btnKey })}
          </button>
        </div>
        {error ? (
          <p id="jv-err" className="jv-err" role="alert">
            {error}
          </p>
        ) : null}
        {mode === "problem" ? <p className="jv-priv">{copy({ key: "ui.composer.privacy" })}</p> : null}
      </form>
    );
  },
);
export default Composer;

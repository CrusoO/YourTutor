"use client";

import { forwardRef, type FormEvent, type KeyboardEvent } from "react";
import { copy } from "@/lib/jarvis/copy";
import MicButton from "./MicButton";

export type ComposerMode = "problem" | "missing" | "attempt";

/**
 * The one message box, pinned under the conversation. The learner types (or says) a problem, a question, a missing number
 * or an answer. The text lives in the parent's memory only. The microphone shows only when `mic` is passed.
 */
const Composer = forwardRef<
  HTMLTextAreaElement,
  {
    mode: ComposerMode;
    /** True once the learner agreed to talk with Brownie's AI: the line under the box must then say their words can be sent. */
    aiOn?: boolean;
    /** The answer lane is on: signing up was the consent, so the line says only that words are read on this device first. */
    lane?: boolean;
    unit?: string;
    error?: string | null;
    value: string;
    onChange: (text: string) => void;
    onSubmit: (text: string) => void;
    voicePick?: { gender: "female" | "male"; onToggle: () => void } | null;
    mic: { listening: boolean; sending: boolean; onToggle: () => void; paused?: boolean; lang?: "en" | "hi"; onLang?: () => void } | null;
    /** Brownie's voice is switched off: say so on screen, with one tap to turn it back on. */
    voiceOff?: { onTurnOn: () => void } | null;
  }
>(function Composer({ mode, aiOn, lane, unit, error, value, onChange, onSubmit, mic, voiceOff, voicePick }, ref) {
  const labelKey = mode === "problem" ? "ui.composer.label" : mode === "attempt" ? "ui.attempt.label" : "ui.composer.missing.label";
  const phKey = mode === "problem" ? "ui.composer.placeholder" : mode === "attempt" ? "ui.attempt.placeholder" : "ui.composer.missing.placeholder";
  const btnKey = mode === "attempt" ? "ui.attempt.send" : "ui.composer.send";
  const listening = !!mic?.listening;

  function send(e?: FormEvent) {
    e?.preventDefault();
    if (!value.trim()) return;
    onSubmit(value);
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault(); // stops the Enter from also pressing the button that takes focus next
      send();
    }
  }
  return (
    <form onSubmit={send} data-testid="jv-composer" className="jv-form">
      <div className="jv-comp">
        <label className="jv-sr" htmlFor="jv-input">
          {copy({ key: labelKey, params: { unit: unit ?? "" } })}
        </label>
        <textarea
          id="jv-input"
          ref={ref}
          rows={1}
          value={value}
          placeholder={copy({ key: listening ? "ui.mic.placeholder" : phKey })}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKey}
          aria-describedby={error ? "jv-err" : undefined}
          autoComplete="off"
        />
        {mic ? <MicButton listening={mic.listening} onToggle={mic.onToggle} /> : null}
        {mic?.onLang ? (
          <button type="button" className="jv-btn sec jv-miclang" onClick={mic.onLang} aria-label={copy({ key: mic.lang === "hi" ? "ui.mic.lang.label.hi" : "ui.mic.lang.label.en" })} data-testid="jv-miclang">
            {copy({ key: mic.lang === "hi" ? "ui.mic.lang.hi" : "ui.mic.lang.en" })}
          </button>
        ) : null}
        {voicePick ? (
          <button type="button" className="jv-btn sec jv-voicepick" onClick={voicePick.onToggle} aria-label={copy({ key: "ui.voice.pick.label" })} data-testid="jv-voicepick">
            {copy({ key: voicePick.gender === "female" ? "ui.voice.pick.female" : "ui.voice.pick.male" })}
          </button>
        ) : null}
        <button type="submit" className="jv-btn pri jv-send">
          <span className="jv-sr">{copy({ key: btnKey })}</span>
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>
      </div>
      {voiceOff ? (
        <p className="jv-listen" role="status" data-testid="jv-voice-off">
          {copy({ key: "ui.voice.off.note" })}{" "}
          <button type="button" className="jv-btn sec" onClick={voiceOff.onTurnOn}>
            {copy({ key: "ui.voice.off.on" })}
          </button>
        </p>
      ) : null}
      {mic?.paused && !listening ? (
        <p className="jv-listen" role="status" data-testid="jv-mic-paused">
          {copy({ key: "ui.mic.paused" })}
        </p>
      ) : null}
      {listening || mic?.sending ? (
        <p className="jv-listen" role="status" data-testid="jv-listening">
          {copy({ key: listening ? "ui.mic.listening" : "ui.mic.sending" })}
        </p>
      ) : null}
      {error ? (
        <p id="jv-err" className="jv-err" role="alert">
          {error}
        </p>
      ) : null}
      {mode === "problem" ? <p className="jv-priv">{copy({ key: lane || aiOn ? "ui.composer.privacy.lane" : "ui.composer.privacy" })}</p> : null}
    </form>
  );
});
export default Composer;

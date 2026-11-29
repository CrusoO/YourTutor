"use client";

import { useEffect, useRef, useState } from "react";
import { copy } from "@/lib/jarvis/copy";
import { jarvisListenEnabled } from "@/lib/flags";

type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};

function ctor(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/** Fills the text box with what was said. Renders nothing unless listening is switched on and the browser supports it. */
export default function MicButton({ lang, onTranscript }: { lang: string; onTranscript: (text: string) => void }) {
  const [listening, setListening] = useState(false);
  const [failed, setFailed] = useState(false);
  const rec = useRef<Recognition | null>(null);
  useEffect(() => () => rec.current?.stop(), []);

  if (!jarvisListenEnabled() || !ctor()) return null;

  function toggle() {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const R = ctor();
    if (!R) return;
    const r = new R();
    r.lang = lang;
    r.interimResults = false;
    r.onresult = (e) => {
      const text = Array.from(e.results, (res) => res[0]?.transcript ?? "").join(" ").trim();
      if (text) onTranscript(text);
    };
    r.onerror = () => setFailed(true);
    r.onend = () => setListening(false);
    rec.current = r;
    setFailed(false);
    setListening(true);
    r.start();
  }

  return (
    <>
      <button type="button" className="jv-tog" aria-pressed={listening} onClick={toggle} aria-describedby="jv-mic-note">
        {copy({ key: listening ? "ui.mic.stop" : "ui.mic.start" })}
      </button>
      <span id="jv-mic-note" className="jv-sr">
        {copy({ key: "ui.mic.note" })}
      </span>
      {failed ? <span role="alert" className="jv-sr">{copy({ key: "ui.mic.error" })}</span> : null}
    </>
  );
}

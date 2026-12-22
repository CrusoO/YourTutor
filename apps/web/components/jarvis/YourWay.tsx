"use client";

import { copy } from "@/lib/jarvis/copy";

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/**
 * "Your way": the few settings that change how Brownie talks, as two toggle chips in the header. Only what exists today is offered:
 * the voice (on or off) and the pace (slower or normal). Each part is left out when the device cannot use it, and with nothing to
 * change the bar is not drawn at all. Both choices are kept on this device only.
 */
export default function YourWay({ voice, slow }: { voice: { on: boolean; onToggle: () => void } | null; slow: { on: boolean; onToggle: () => void } | null }) {
  if (!voice && !slow) return null;
  return (
    <div className="jv-way" role="group" aria-label={copy({ key: "ui.way.label" })} data-testid="jv-way">
      {voice ? (
        <button type="button" className="jv-way-btn jv-way-voice" aria-pressed={voice.on} onClick={voice.onToggle} data-testid="jv-way-voice">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" {...stroke}>
            <path d="M4 10v4h4l5 4V6L8 10z" />
            {voice.on ? <path d="M16 9a4 4 0 0 1 0 6" /> : <path d="M17 9l4 6M21 9l-4 6" />}
          </svg>
          <span className="jv-way-t">{copy({ key: voice.on ? "ui.way.voice.on" : "ui.way.voice.off" })}</span>
        </button>
      ) : null}
      {slow ? (
        <button type="button" className="jv-way-btn jv-way-slow" aria-pressed={slow.on} onClick={slow.onToggle} data-testid="jv-way-slow">
          {copy({ key: "ui.way.slower" })}
        </button>
      ) : null}
    </div>
  );
}

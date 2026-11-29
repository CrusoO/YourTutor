"use client";

import { copy } from "@/lib/jarvis/copy";

/** Voice (off until tapped), Captions, and the way back to a blank screen. One compact row of pills. */
export default function ToggleBar({
  voiceAvailable,
  voice,
  captions,
  onVoice,
  onCaptions,
  onNew,
}: {
  voiceAvailable: boolean;
  voice: boolean;
  captions: boolean;
  onVoice: () => void;
  onCaptions: () => void;
  onNew: () => void;
}) {
  return (
    <div className="jv-bar" role="group" aria-label={copy({ key: "ui.toggle.group" })}>
      {voiceAvailable ? (
        <button type="button" className="jv-tog" aria-pressed={voice} onClick={onVoice}>
          {copy({ key: "ui.toggle.voice" })}
        </button>
      ) : null}
      <button type="button" className="jv-tog" aria-pressed={captions} onClick={onCaptions}>
        {copy({ key: "ui.toggle.captions" })}
      </button>
      <button type="button" className="jv-tog" onClick={onNew}>
        {copy({ key: "ui.new" })}
      </button>
    </div>
  );
}

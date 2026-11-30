"use client";

import { copy } from "@/lib/jarvis/copy";

/** The round microphone beside Send. The parent decides whether it exists at all (voice switch, listening switch, browser support). */
export default function MicButton({
  listening,
  onToggle,
}: {
  listening: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <button
        type="button"
        className={`jv-mic${listening ? " on" : ""}`}
        onClick={onToggle}
        aria-describedby="jv-mic-note"
        data-testid="jv-mic"
      >
        <svg
          viewBox="0 0 24 24"
          width="24"
          height="24"
          aria-hidden="true"
          focusable="false"
        >
          {listening ? (
            <rect
              x="7"
              y="7"
              width="10"
              height="10"
              rx="2"
              fill="currentColor"
            />
          ) : (
            <>
              <rect
                x="9"
                y="3"
                width="6"
                height="11"
                rx="3"
                fill="currentColor"
              />
              <path
                d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"
                stroke="currentColor"
                strokeWidth="2"
                fill="none"
                strokeLinecap="round"
              />
            </>
          )}
        </svg>
        <span className="jv-sr">
          {copy({ key: listening ? "ui.mic.stop" : "ui.mic.start" })}
        </span>
      </button>
      <span id="jv-mic-note" className="jv-sr">
        {copy({ key: "ui.mic.note" })}
      </span>
    </>
  );
}

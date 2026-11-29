"use client";

import { copy } from "@/lib/jarvis/copy";

/** Three hints, then the honest "I am still stuck" button. Shown only while a step can use them. */
export default function HintBar({
  showHint,
  hintsUsed,
  onHint,
  onStuck,
  videoOffered,
}: {
  showHint: boolean;
  hintsUsed: number;
  onHint: () => void;
  onStuck: () => void;
  videoOffered: boolean;
}) {
  return (
    <>
      <div className="jv-acts" style={{ paddingTop: 0 }}>
        {showHint ? (
          <button type="button" className="jv-btn sec" onClick={onHint} disabled={hintsUsed >= 3}>
            {copy({ key: "ui.hint.button" })}
          </button>
        ) : null}
        <button type="button" className="jv-btn sec" onClick={onStuck}>
          {copy({ key: "ui.stuck.button" })}
        </button>
        {showHint && hintsUsed > 0 ? <span className="jv-note" style={{ alignSelf: "center", padding: 0 }}>{copy({ key: "ui.hint.count", params: { n: Math.min(3, hintsUsed) } })}</span> : null}
      </div>
      {videoOffered ? (
        <p className="jv-note" role="status">
          {copy({ key: "ui.stuck.video" })}
        </p>
      ) : null}
    </>
  );
}

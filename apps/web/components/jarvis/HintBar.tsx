"use client";

import { copy } from "@/lib/jarvis/copy";

/** Three hints, then the honest "I am still stuck" button. Shown only while a step can use them. */
export default function HintBar({
  showHint,
  hintsUsed,
  onHint,
  onStuck,
  videoOffered,
  ladder,
}: {
  showHint: boolean;
  hintsUsed: number;
  onHint: () => void;
  onStuck: () => void;
  videoOffered: boolean;
  /** In an attempt step with a help ladder: rungs used so far and in total. When all are used the next ask shows the worked answer. */
  ladder?: { used: number; total: number };
}) {
  const used = Math.min(3, hintsUsed);
  const spent = used >= 3;
  return (
    <>
      <div className="jv-acts jv-help">
        {showHint ? (
          <button type="button" className="jv-btn sec" onClick={onHint} disabled={spent}>
            {spent ? copy({ key: "ui.hint.count", params: { n: 3 } }) : copy({ key: "ui.hint.button" })}
          </button>
        ) : null}
        <button type="button" className="jv-btn sec" onClick={onStuck}>
          {copy({ key: ladder && ladder.total > 0 && ladder.used >= ladder.total ? "ui.stuck.show" : "ui.stuck.button" })}
        </button>
        {showHint && used > 0 && !spent ? <span className="jv-note jv-count">{copy({ key: "ui.hint.count", params: { n: used } })}</span> : null}
      </div>
      {videoOffered ? (
        <p className="jv-note" role="status">
          {copy({ key: "ui.stuck.video" })}
        </p>
      ) : null}
    </>
  );
}

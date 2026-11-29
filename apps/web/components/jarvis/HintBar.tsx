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
          {copy({ key: "ui.stuck.button" })}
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

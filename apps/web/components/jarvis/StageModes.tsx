"use client";

import { copy } from "@/lib/jarvis/copy";

export type StageMode = "picture" | "board" | "video";

const ITEMS: Array<[StageMode, string]> = [
  ["picture", "ui.stage.picture"],
  ["board", "ui.stage.board"],
  ["video", "ui.stage.video"],
];

/**
 * The switch in the title bar of the stage: the picture (3D or flat diagram), the whiteboard, and the video. The learner can press it,
 * and Brownie moves it by itself when a different kind of help fits (a picture for a part, the board for working something out).
 */
export default function StageModes({ mode, onChange, picture = true }: { mode: StageMode; onChange: (m: StageMode) => void; picture?: boolean }) {
  return (
    <div className="jv-modes" role="group" aria-label={copy({ key: "ui.stage.modes" })} data-testid="jv-modes">
      {ITEMS.filter(([id]) => picture || id !== "picture").map(([id, key]) => (
        <button key={id} type="button" className={mode === id ? "on" : ""} aria-pressed={mode === id} onClick={() => onChange(id)}>
          {copy({ key })}
        </button>
      ))}
    </div>
  );
}

"use client";

import { useRef } from "react";
import { copy } from "@/lib/jarvis/copy";

export type StageMode = "picture" | "board" | "video";

const ITEMS: Array<[StageMode, string]> = [
  ["picture", "ui.stage.picture"],
  ["board", "ui.stage.board"],
  ["video", "ui.stage.video"],
];

/**
 * The tabs at the top of the panel: Picture (3D or a flat diagram), Board and Video. Equal widths, 44 px high, the full word always
 * shown. The learner can press a tab, and Brownie moves it by itself when a different kind of help fits (a picture for a part, the
 * board for working something out). It is a tablist: one tab is in the tab order, and the arrow keys move between them.
 */
export default function StageModes({ mode, onChange, picture = true }: { mode: StageMode; onChange: (m: StageMode) => void; picture?: boolean }) {
  const list = useRef<HTMLDivElement>(null);
  const items = ITEMS.filter(([id]) => picture || id !== "picture");
  const active = items.some(([id]) => id === mode) ? mode : items[0]![0];
  const onKey = (e: React.KeyboardEvent) => {
    const at = items.findIndex(([id]) => id === active);
    const to = e.key === "ArrowRight" || e.key === "ArrowDown" ? (at + 1) % items.length : e.key === "ArrowLeft" || e.key === "ArrowUp" ? (at - 1 + items.length) % items.length : e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange(items[to]![0]);
    list.current?.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus();
  };
  return (
    <div ref={list} className="jv-modes" role="tablist" aria-label={copy({ key: "ui.stage.modes" })} data-testid="jv-modes" onKeyDown={onKey}>
      {items.map(([id, key]) => (
        <button key={id} type="button" role="tab" id={`jv-tab-${id}`} aria-selected={active === id} aria-controls="jv-board-panel" tabIndex={active === id ? 0 : -1} onClick={() => onChange(id)}>
          {copy({ key })}
        </button>
      ))}
    </div>
  );
}

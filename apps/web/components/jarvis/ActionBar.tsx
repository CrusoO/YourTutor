"use client";

import { forwardRef } from "react";
import { copy } from "@/lib/jarvis/copy";
import type { Say } from "@/lib/jarvis/types";

export interface BarAction {
  id: string;
  label: Say;
  kind: "choice" | "primary" | "secondary";
  onPick: () => void;
}

/** Quick replies under Brownie's newest message: tap choices, Continue, and so on. Once one is used they are replaced by an echo in the thread. */
/** `lettered` (during a lesson) shows the choices as rows with A, B, C keys, the way the predict question is drawn. */
const ActionBar = forwardRef<HTMLDivElement, { actions: BarAction[]; label?: string; lettered?: boolean }>(function ActionBar({ actions, label, lettered }, ref) {
  if (!actions.length) return null;
  return (
    <div className={`jv-acts jv-quick${lettered ? " lettered" : ""}`} ref={ref} role="group" aria-label={label} data-testid="jv-quick">
      {actions.map((a) => (
        <button key={a.id} type="button" className={`jv-btn${a.kind === "primary" ? " pri" : a.kind === "secondary" ? " sec" : " choice"}`} onClick={a.onPick}>
          {copy(a.label)}
        </button>
      ))}
    </div>
  );
});
export default ActionBar;

"use client";

import { copy } from "@/lib/jarvis/copy";
import type { Emotion } from "@/lib/jarvis/ui/emotion";
import BrownieFace from "./BrownieFace";

const LABEL: Partial<Record<Emotion, string>> = {
  listening: "ui.status.listening",
  thinking: "ui.status.thinking",
  speaking: "ui.status.speaking",
  sleepy: "ui.status.sleepy",
};

/**
 * Brownie's status bar above the composer: the ghost hangs on it, its head and paws over the top edge and its legs out below, and the bar
 * says in words what Brownie is doing. The body is drawn behind the bar and the paws in front of it, so the bar sits between them.
 */
export default function BrownieBar({ emotion }: { emotion: Emotion }) {
  const key = LABEL[emotion] ?? "ui.status.ready";
  return (
    <div className="jv-barwrap">
    <div className={`jv-bar e-${emotion}`} data-testid="jv-bar">
      <BrownieFace emotion={emotion} layer="back" />
      <div className="jv-bar-pill" role="status">
        <span className="jv-bar-wave" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span>{copy({ key })}</span>
      </div>
      <BrownieFace emotion={emotion} layer="front" />
    </div>
    </div>
  );
}

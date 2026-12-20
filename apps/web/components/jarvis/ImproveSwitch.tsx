"use client";

import { useEffect, useState } from "react";
import { copy } from "@/lib/jarvis/copy";
import type { ImproveDeps } from "@/lib/jarvis/ui/deps";

/**
 * "Help improve Brownie": shown only to a signed-in adult, and only when the deployment has it on. Off until they turn it on; they can
 * turn it off at any time. It says in plain words what is sent and what is not. Nothing is sent from here: the switch only records the choice.
 */
export default function ImproveSwitch({ improve }: { improve: ImproveDeps }) {
  const [state, setState] = useState<{ available: boolean; on: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    improve.status().then((s) => live && setState(s), () => live && setState(null));
    return () => {
      live = false;
    };
  }, [improve]);
  if (!state?.available) return null;
  async function flip() {
    if (!state) return;
    try {
      setState(await improve.set(!state.on));
    } catch {
      /* the choice did not save: the switch stays as it was */
    }
  }
  return (
    <div className="jv-improve" data-testid="jv-improve">
      <label className="jv-switch">
        <input type="checkbox" role="switch" className="jv-sw" checked={state.on} onChange={() => void flip()} data-testid="jv-improve-box" />
        <span>{copy({ key: "ui.improve.label" })}</span>
      </label>
      <p className="jv-improve-note">{copy({ key: "ui.improve.sent" })}</p>
      <p className="jv-improve-note">{copy({ key: "ui.improve.never" })}</p>
    </div>
  );
}

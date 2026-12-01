"use client";

import Link from "next/link";
import { applyComfort, readComfort, saveComfort } from "@/lib/comfort";
import { copy } from "@/lib/jarvis/copy";

/** Flip between light and dark and remember it: the same setting as Settings > Comfort, so the whole app agrees. */
function toggleTheme() {
  const root = document.documentElement;
  const explicit = root.getAttribute("data-theme");
  const dark = explicit ? explicit === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  const next = { ...readComfort(), theme: dark ? ("light" as const) : ("dark" as const) };
  applyComfort(next);
  saveComfort(next);
}

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** The narrow rail down the left of the tutor screen (the retro layout): home, a new question, a theme switch. */
export default function Rail({ onNew }: { onNew: () => void }) {
  return (
    <aside className="jv-rail" aria-label={copy({ key: "ui.rail.label" })} data-testid="jv-rail">
      <Link href="/brownie-chat" className="jv-rail-logo" aria-label={copy({ key: "ui.rail.home" })} title={copy({ key: "ui.rail.home" })}>
        B
      </Link>
      <button type="button" className="jv-rail-btn" onClick={onNew} aria-label={copy({ key: "ui.rail.new" })} title={copy({ key: "ui.rail.new" })}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" {...stroke}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      <span className="jv-rail-fill" />
      <button type="button" className="jv-rail-btn" onClick={toggleTheme} aria-label={copy({ key: "ui.rail.theme" })} title={copy({ key: "ui.rail.theme" })}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" {...stroke}>
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      </button>
    </aside>
  );
}

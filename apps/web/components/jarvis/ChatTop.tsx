"use client";

import { copy } from "@/lib/jarvis/copy";

/**
 * The top of the conversation in the retro layout: the CHAT, PRACTICE and NOTES tabs, an honest "not yet checked" badge when the picture
 * has not been reviewed, and the title of what is being learned with its tags. Practice and Notes are not built on this screen yet, so
 * they are shown as unavailable instead of pretending to work.
 */
export default function ChatTop({ title, tags, unchecked }: { title: string; tags: string[]; unchecked: boolean }) {
  return (
    <div className="jv-top" data-testid="jv-top">
      <div className="jv-toprow">
        <nav className="jv-tabs" aria-label={copy({ key: "ui.tabs.label" })}>
          <span className="jv-tab on" aria-current="page">
            {copy({ key: "ui.tab.chat" })}
          </span>
          <button type="button" className="jv-tab" disabled title={copy({ key: "ui.tab.soon" })}>
            {copy({ key: "ui.tab.practice" })}
          </button>
          <button type="button" className="jv-tab" disabled title={copy({ key: "ui.tab.soon" })}>
            {copy({ key: "ui.tab.notes" })}
          </button>
        </nav>
        {unchecked ? (
          <span className="jv-unchecked" data-testid="jv-unchecked">
            <i aria-hidden="true" />
            {copy({ key: "ui.badge.unchecked" })}
          </span>
        ) : null}
      </div>
      <div className="jv-ttl">
        <h2>{title}</h2>
        {tags.length ? <p className="jv-tags">{tags.map((t) => `#${t}`).join(" ")}</p> : null}
      </div>
    </div>
  );
}

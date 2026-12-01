"use client";

import { copy } from "@/lib/jarvis/copy";

/**
 * The top of the conversation in the retro layout: the CHAT, PRACTICE and NOTES tabs, an honest "not yet checked" badge when the picture
 * has not been reviewed, and the title of what is being learned with its tags. Practice and Notes are not built on this screen yet, so
 * they are shown as unavailable instead of pretending to work.
 */
export default function ChatTop({ title, tags, unchecked, status, subtitle }: { title: string; tags: string[]; unchecked: boolean; status: string; subtitle?: string }) {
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
      </div>
      <div className="jv-ttl">
        <div>
          <h2>{title}</h2>
          {tags.length ? (
            <p className="jv-tags">
              {tags.map((t) => (
                <span key={t} className="jv-tag">{`#${t}`}</span>
              ))}
            </p>
          ) : subtitle ? <p className="jv-sub">{subtitle}</p> : null}
        </div>
        {unchecked ? (
          <span className="jv-status warn" data-testid="jv-unchecked">
            <i aria-hidden="true" />
            {copy({ key: "ui.badge.unchecked" })}
          </span>
        ) : (
          <span className="jv-status" role="status" data-testid="jv-status">
            <i aria-hidden="true" />
            {status}
          </span>
        )}
      </div>
    </div>
  );
}

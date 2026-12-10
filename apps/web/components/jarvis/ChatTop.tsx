"use client";

import { copy } from "@/lib/jarvis/copy";

/** The title with its last word set in the accent italic ("Why does a bulb glow?" -> "glow?"), the way the tutor screen is drawn. */
function Title({ text }: { text: string }) {
  const at = text.lastIndexOf(" ");
  if (at < 1) return <>{text}</>;
  return (
    <>
      {text.slice(0, at + 1)}
      <em>{text.slice(at + 1)}</em>
    </>
  );
}

/**
 * The top of the conversation: the subject tags in small capitals, the title of what is being learned, and an honest "not yet checked"
 * badge when the picture has not been reviewed. (Practice and Progress live in the rail; they are not built on this screen yet.)
 */
export default function ChatTop({ title, tags, unchecked, status, subtitle }: { title: string; tags: string[]; unchecked: boolean; status: string; subtitle?: string }) {
  return (
    <div className="jv-top" data-testid="jv-top">
      <div className="jv-ttl">
        <div className="jv-ttl-main">
          {tags.length ? (
            <p className="jv-tags">
              {tags.map((t) => (
                <span key={t} className="jv-tag">{t}</span>
              ))}
            </p>
          ) : null}
          <h2>
            <Title text={title} />
          </h2>
          {!tags.length && subtitle ? <p className="jv-sub">{subtitle}</p> : null}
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

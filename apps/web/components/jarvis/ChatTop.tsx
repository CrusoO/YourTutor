"use client";

import type { ReactNode } from "react";
import { copy } from "@/lib/jarvis/copy";

/**
 * The header of the conversation: the page title in the serif face (the only big title on the screen), the lesson steps as chips
 * beneath it, and on the right the "Your way" bar, the status and the More menu. The steps live here, in the header, never over the
 * thread. A 3D topic adds its own small heading and subject tags under the title, and an honest "not yet checked" badge when the
 * picture has not been reviewed.
 *
 * On a phone the visible title is the short "Ask" (the full name is still what a screen reader hears).
 */
export default function ChatTop({
  topic,
  tags,
  unchecked,
  status,
  track,
  way,
  menu,
  demo,
}: {
  topic?: string;
  tags: string[];
  unchecked: boolean;
  status: string;
  track?: ReactNode;
  way?: ReactNode;
  menu?: ReactNode;
  demo?: ReactNode;
}) {
  return (
    <header className="jv-top" data-testid="jv-top">
      {demo}
      <div className="jv-top-main">
        <h1 className="jv-title">
          <span className="jv-sr">{copy({ key: "ui.title" })}</span>
          <span className="jv-t-long" aria-hidden="true">{copy({ key: "ui.title" })}</span>
          <span className="jv-t-short" aria-hidden="true">{copy({ key: "ui.title.short" })}</span>
        </h1>
        {track}
        {topic ? (
          <div className="jv-topic">
            {tags.length ? (
              <p className="jv-tags">
                {tags.map((t) => (
                  <span key={t} className="jv-tag">{t}</span>
                ))}
              </p>
            ) : null}
            <h2>{topic}</h2>
          </div>
        ) : null}
      </div>
      <div className="jv-top-side">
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
        {way}
        {menu}
      </div>
    </header>
  );
}

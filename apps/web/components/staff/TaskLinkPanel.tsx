"use client";

import { useState } from "react";
import { browserShareEnv, lessonLink, MAX_TOPIC_CHARS, shareLesson } from "@/lib/chat/share";
import { useCopy } from "@/lib/locale";

/**
 * Teacher: write a question, get a link that opens Brownie on it. The link carries the question and nothing else (no class, no names,
 * no result), and nothing is sent to the server from here. Students see the question when they open it.
 */
export default function TaskLinkPanel() {
  const copy = useCopy() as unknown as Record<string, string>;
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const clean = text.replace(/\s+/g, " ").trim();
  const ready = clean.length >= 2;
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  async function share() {
    const out = await shareLesson(clean, copy.taskLinkShareTitle, browserShareEnv());
    setNote(out === "copied" ? copy.taskLinkCopied : out === "failed" ? copy.taskLinkFailed : "");
  }

  return (
    <section className="stack" data-testid="teacher-tasklink" aria-labelledby="tasklink-h">
      <h2 id="tasklink-h">{copy.taskLinkTitle}</h2>
      <p className="muted">{copy.taskLinkHint}</p>
      <label>
        {copy.taskLinkQuestion}
        <input
          value={text}
          maxLength={MAX_TOPIC_CHARS}
          onChange={(e) => {
            setText(e.target.value);
            setNote("");
          }}
          placeholder={copy.taskLinkExample}
        />
      </label>
      {ready ? (
        <p data-testid="tasklink-url" style={{ overflowWrap: "anywhere" }}>
          {lessonLink(origin, clean)}
        </p>
      ) : null}
      <button type="button" disabled={!ready} onClick={() => void share()}>
        {copy.taskLinkShare}
      </button>
      {note ? <p role="status">{note}</p> : null}
      <p className="muted">{copy.taskLinkPrivacy}</p>
    </section>
  );
}

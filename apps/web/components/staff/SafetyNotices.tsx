"use client";

import { useEffect, useState } from "react";
import { Helplines } from "@/components/chat/Helplines";
import { acknowledgeSafetyFlag, safetyNotices, type Helpline, type SafetyNotice } from "@/lib/api";
import { currentLocale, useCopy } from "@/lib/locale";

const when = (iso: string) =>
  new Date(iso).toLocaleString(currentLocale(), { dateStyle: "medium", timeStyle: "short" });

/** Guardian: a child wrote something that may mean they are not safe. Covers every child of this guardian, not only
    the one on screen. The server never sends the words or the kind of signal, so this cannot show them. */
export default function SafetyNotices() {
  const copy = useCopy();
  const [notices, setNotices] = useState<SafetyNotice[]>([]);
  const [lines, setLines] = useState<Helpline[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState("");
  const [saveFailed, setSaveFailed] = useState("");

  useEffect(() => {
    safetyNotices()
      .then((data) => {
        setNotices(data.notices);
        setLines(data.helplines);
      })
      .catch(() => setLoadFailed(true));
  }, []);

  async function done(notice: SafetyNotice) {
    setSaving(notice.student_id);
    setSaveFailed("");
    try {
      for (const flag of notice.flag_ids) await acknowledgeSafetyFlag(notice.student_id, flag);
      setNotices((all) => all.filter((n) => n.student_id !== notice.student_id));
    } catch {
      setSaveFailed(notice.student_id);
    } finally {
      setSaving("");
    }
  }

  // A check that failed must not look like "nothing to worry about".
  if (loadFailed) return <p role="alert">{copy.guardianSafetyLoadFailed}</p>;
  return (
    <>
      {notices.map((notice) => {
        const say = (text: string) =>
          text.replaceAll("{name}", notice.student_name).replace("{when}", when(notice.last_at));
        const heading = `safety-${notice.student_id}`;
        return (
          <section
            key={notice.student_id}
            className="card stack"
            style={{ borderColor: "var(--c-danger)", background: "var(--c-danger-soft)" }}
            aria-labelledby={heading}
            data-testid="guardian-safety"
          >
            <h2 id={heading}>{say(copy.guardianSafetyTitle)}</h2>
            <p>{say(copy.guardianSafetyText)}</p>
            <p>{copy.guardianSafetyTalk}</p>
            {lines.length ? <p>{copy.guardianSafetyLines}</p> : null}
            <Helplines list={lines} />
            {notice.paused ? <p>{say(copy.guardianSafetyPaused)}</p> : null}
            {saveFailed === notice.student_id ? <p role="alert">{copy.guardianSafetySaveFailed}</p> : null}
            <button type="button" disabled={saving !== ""} onClick={() => void done(notice)}>
              {say(copy.guardianSafetyDone)}
            </button>
          </section>
        );
      })}
    </>
  );
}

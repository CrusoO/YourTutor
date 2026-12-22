"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { prefetchSession, useStarting } from "@/lib/useStarting";
import {
  getChapterSkills,
  locale,
  startSession,
  startSkipAhead,
  type ChapterCard,
  type PathSkill,
} from "@/lib/api";

import { useStudent } from "@/lib/useStudent";
import StatusChip from "@/components/flow/StatusChip";
import { useCopy } from "@/lib/locale";
import { SkeletonCard } from "@/components/learn/SkeletonCard";
import { LEARN_COPY_EN } from "@/components/learn/copy";

/** Chapter page: the skill path, a start button, and Skip ahead on every skill. */
export default function ChapterPage() {
  const params = useParams<{ id: string }>();
  const chapterId = decodeURIComponent(String(params?.id ?? ""));
  const router = useRouter();
  const copy = useCopy();
  const student = useStudent();
  const [chapter, setChapter] = useState<Omit<ChapterCard, "recommended"> | null>(null);
  const [skills, setSkills] = useState<PathSkill[]>([]);
  const [error, setError] = useState("");
  const starting = useStarting();

  useEffect(() => {
    prefetchSession(router);
  }, [router]);

  useEffect(() => {
    if (!student) return;
    getChapterSkills(student.student_id, chapterId)
      .then((body) => {
        setChapter(body.chapter);
        setSkills(body.skills);
      })
      .catch(() => setError(copy.loadError));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student, chapterId]);

  function start() {
    if (!student) return;
    setError("");
    void starting.run("chapter", async () => {
      const session = await startSession("practice", student.student_id, chapterId);
      router.push(`/session/${session.id}`);
    });
  }

  function skip(skillId: string) {
    if (!student) return;
    setError("");
    void starting.run(
      `skip:${skillId}`,
      async () => {
        const session = await startSkipAhead(student.student_id, chapterId, skillId);
        router.push(`/session/${session.id}`);
      },
      (err) => (String(err).includes("test_out_unavailable") ? copy.skipAheadUnavailable : copy.loadError),
    );
  }

  if (!student || (!chapter && !error)) {
    return (
      <main className="stack">
        <SkeletonCard label={LEARN_COPY_EN.loading} />
      </main>
    );
  }

  return (
    <main className="stack">
      <p>
        <Link href="/chapters" className="back-link">← {copy.chapterBack}</Link>
      </p>
      {chapter ? (
        <>
          <h1>{chapter.title}</h1>
          <StatusChip status={chapter.status} copy={copy} />
          <button type="button" onClick={start} {...starting.buttonProps("chapter")} data-testid="start-chapter">
            {starting.label("chapter", copy.startChapter)}
          </button>
          <h2>{copy.skillPathTitle}</h2>
          <ol className="path plain stack">
            {skills.map((skill) => (
              <li
                key={skill.id}
                className={`card skill${skill.current ? " current" : ""}${skill.unlocked ? "" : " dim"}`}
                data-testid={`skill-${skill.id}`}
                data-unlocked={skill.unlocked}
              >
                <div className="row">
                  <strong>{skill.title}</strong>
                  <StatusChip status={skill.status} copy={copy} />
                </div>
                <span className="muted">
                  {skill.current ? `${copy.upNext} · ` : ""}
                  {!skill.unlocked ? `${copy.locked} · ` : ""}
                  {skill.has_lesson ? copy.hasLesson : copy.practiceOnly}
                </span>
                {skill.level < 4 ? (
                  <button type="button" className="ghost" onClick={() => skip(skill.id)} {...starting.buttonProps(`skip:${skill.id}`)}>
                    {starting.label(`skip:${skill.id}`, copy.skipAhead)}
                  </button>
                ) : null}
              </li>
            ))}
          </ol>
          <p className="muted">{copy.skipAheadWhy}</p>
        </>
      ) : null}
      {starting.status}
      {error || starting.error ? (
        <p className="banner" role="alert">
          {error || starting.error}
        </p>
      ) : null}
    </main>
  );
}

"use client";

import { useState } from "react";
import { heroCheck, type HeroReply } from "./landing-extras";
import styles from "./HeroVisual.module.css";

/** Brownie's face, the same smile as the animated lessons (the arc curves down: a smile). */
function Face({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" focusable="false" className={styles.face}>
      <rect x="2" y="2" width="36" height="36" rx="11" fill="var(--c-accent)" />
      <circle cx="14" cy="17" r="2.8" fill="var(--c-accent-fg)" />
      <circle cx="26" cy="17" r="2.8" fill="var(--c-accent-fg)" />
      <path d="M13 25c2 3 5 4.4 7 4.4s5-1.4 7-4.4" fill="none" stroke="var(--c-accent-fg)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

/** y = x² − 9 as a mini picture: the curve crosses the axis at exactly −3 and 3 (a quadratic through (20,10), (60,52±), (100,10)). */
function BoardArt() {
  return (
    <svg viewBox="0 0 120 80" aria-hidden="true" focusable="false">
      <path d="M8 52H112M60 4V78" stroke="var(--c-muted)" strokeWidth="1.2" />
      <path className={styles.curve} d="M20 10Q60 122 100 10" stroke="var(--c-accent)" strokeWidth="3" fill="none" strokeLinecap="round" />
      <circle cx="40" cy="52" r="4" fill="var(--c-pen-red)" />
      <circle cx="80" cy="52" r="4" fill="var(--c-pen-red)" />
    </svg>
  );
}

function MoleculeArt() {
  return (
    <svg viewBox="0 0 80 64" aria-hidden="true" focusable="false">
      <path d="M40 30L19 48M40 30L61 48" stroke="var(--c-muted)" strokeWidth="4" strokeLinecap="round" />
      <circle cx="40" cy="28" r="15" fill="var(--c-pen-red)" />
      <circle cx="35" cy="23" r="4" fill="var(--c-surface)" opacity=".45" />
      <circle cx="17" cy="49" r="9" fill="var(--c-surface-2)" stroke="var(--c-muted)" strokeWidth="1.5" />
      <circle cx="63" cy="49" r="9" fill="var(--c-surface-2)" stroke="var(--c-muted)" strokeWidth="1.5" />
    </svg>
  );
}

const REPLIES: Record<string, HeroReply> = heroCheck.replies;

/** The sample question. Every answer gets its own reply, so one tap shows what "finds out what you know first" means. */
function SampleCard() {
  const [picked, setPicked] = useState<string | null>(null);
  const [replyId, setReplyId] = useState<string | null>(null);
  const reply = replyId ? (REPLIES[replyId] ?? null) : null;

  function choose(id: string) {
    setPicked(id);
    setReplyId(id);
  }
  function follow(to: string) {
    setReplyId(to);
    setPicked(to === "negative" ? "good" : to === "half" ? "half" : picked);
  }

  return (
    <section className={styles.card} data-testid="hero-check" aria-label={heroCheck.label}>
      <div className={styles.cardTop}>
        <Face />
        <span className={styles.who}>Brownie</span>
        <span className={styles.sample}>{heroCheck.label}</span>
      </div>
      <p className={styles.question}>{heroCheck.question}</p>
      <p className={styles.tryIt}>{heroCheck.tryIt}</p>
      <div className={styles.options} role="group" aria-label={heroCheck.question}>
        {heroCheck.choices.map((choice, index) => (
          <button
            key={choice.id}
            type="button"
            className={styles.option}
            aria-pressed={picked === choice.id}
            data-testid={`hero-choice-${choice.id}`}
            onClick={() => choose(choice.id)}
          >
            <b aria-hidden="true">{String.fromCharCode(65 + index)}</b>
            {choice.text}
          </button>
        ))}
      </div>
      <div className={styles.reply} aria-live="polite" data-testid="hero-reply">
        {reply ? (
          <div className={styles.bubbleRow} key={replyId}>
            <Face size={24} />
            <div>
              <p className={styles.bubble}>{reply.text}</p>
              <span className={reply.tone === "ok" ? `${styles.tag} ${styles.tagOk}` : styles.tag}>{reply.tag}</span>
              {reply.action ? (
                <button type="button" className={styles.follow} onClick={() => follow(reply.action!.to)}>
                  {reply.action.label}
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <p className={`${styles.bubble} ${styles.waiting}`}>{heroCheck.waiting}</p>
        )}
      </div>
      <p className={styles.scripted}>{heroCheck.scripted}</p>
    </section>
  );
}

/** Hindi and Nepali keep the translated hero and show the same pictures without any English words. */
function FaceCard() {
  return (
    <div className={`${styles.card} ${styles.faceCard}`} aria-hidden="true">
      <Face size={84} />
      <div className={styles.faceLines}>
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

export function HeroVisual({ english }: { english: boolean }) {
  return (
    <div className={styles.viz} data-testid="hero-visual">
      <div className={styles.paper} aria-hidden="true" />
      <div className={styles.sheet} aria-hidden="true" />
      {english ? (
        <>
          <div className={`${styles.float} ${styles.floatTry}`} aria-hidden="true">
            <span>try it</span>
            <svg viewBox="0 0 80 60" focusable="false">
              <path d="M6 8C30 4 58 14 64 46" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M56 40l8 8 6-10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className={`${styles.float} ${styles.floatNote}`} aria-hidden="true">
            <b>{heroCheck.note.title}</b>
            <span>{heroCheck.note.body}</span>
          </div>
        </>
      ) : null}
      {english ? <SampleCard /> : <FaceCard />}
      <div
        className={`${styles.float} ${styles.floatBoard}`}
        {...(english ? { role: "img", "aria-label": heroCheck.board.name } : { "aria-hidden": true })}
      >
        <BoardArt />
        {english ? <span>{heroCheck.board.label}</span> : null}
      </div>
      <div
        className={`${styles.float} ${styles.float3d}`}
        {...(english ? { role: "img", "aria-label": heroCheck.threeD.name } : { "aria-hidden": true })}
      >
        <MoleculeArt />
        {english ? <span>{heroCheck.threeD.label}</span> : null}
      </div>
    </div>
  );
}

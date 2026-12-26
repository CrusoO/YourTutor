"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { clearStudent, hasStudentToken } from "@/lib/api";
import { resetAnswerAccess } from "@/lib/jarvis/answer";
import { useComfort, type ThemeChoice } from "@/lib/comfort";
import { copy } from "@/lib/jarvis/copy";

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" {...stroke}>
      {children}
    </svg>
  );
}

const THEMES: Array<[ThemeChoice, string]> = [
  ["light", "ui.rail.theme.light"],
  ["dark", "ui.rail.theme.dark"],
  ["auto", "ui.rail.theme.auto"],
];

/** The theme switch: one round button that opens a small menu of Light, Dark and Match my device (the same setting as Comfort in Settings). */
function ThemeMenu() {
  const [comfort, update] = useComfort();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    wrap.current?.querySelector<HTMLElement>('[role="menuitemradio"][aria-checked="true"]')?.focus();
    const away = (e: Event) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && open) {
      setOpen(false);
      button.current?.focus();
      return;
    }
    if (!open || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    const items = [...(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
  };
  return (
    <div className="jv-rail-menu" ref={wrap} onKeyDown={onKey}>
      <button ref={button} type="button" className="jv-rail-btn" aria-haspopup="menu" aria-expanded={open} aria-label={copy({ key: "ui.rail.theme.menu" })} title={copy({ key: "ui.rail.theme" })} onClick={() => setOpen(!open)} data-testid="jv-rail-theme">
        <Icon>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 4a8 8 0 0 0 0 16z" fill="currentColor" />
        </Icon>
      </button>
      {open ? (
        <div className="jv-rail-pop" role="menu" aria-label={copy({ key: "ui.rail.theme.menu" })}>
          {THEMES.map(([id, key]) => (
            <button
              key={id}
              type="button"
              role="menuitemradio"
              aria-checked={comfort.theme === id}
              onClick={() => {
                update({ theme: id });
                setOpen(false);
                button.current?.focus();
              }}
            >
              {copy({ key })}
              {comfort.theme === id ? <span aria-hidden="true">✓</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * The rail down the left of the tutor screen: Brownie's face, then Ask, Learn, Practice and Progress with their names under the icons, a
 * theme switch and Sign in. "Ask" is where you are (pressing it starts a new question). Learn, Practice and Progress open the signed-in
 * screens (subjects, today, chapters); before sign-in they are shown as unavailable instead of pretending to work. Signed in, the last
 * button signs out.
 */
export default function Rail({ onNew }: { onNew: () => void }) {
  const locked = copy({ key: "ui.rail.locked" });
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => setSignedIn(hasStudentToken()), []);
  const dest = (href: string, label: string, icon: React.ReactNode) =>
    signedIn ? (
      <Link href={href} className="jv-rail-btn" data-testid={`jv-rail-${href.slice(1)}`}>
        <Icon>{icon}</Icon>
        <span>{label}</span>
      </Link>
    ) : (
      <button type="button" className="jv-rail-btn" disabled title={locked}>
        <Icon>{icon}</Icon>
        <span>{label}</span>
      </button>
    );
  return (
    <aside className="jv-rail" aria-label={copy({ key: "ui.rail.label" })} data-testid="jv-rail">
      <Link href="/ask" className="jv-rail-logo" aria-label={copy({ key: "ui.rail.home" })} title={copy({ key: "ui.rail.home" })}>
        <svg aria-hidden="true" width="36" height="36" viewBox="0 0 48 48">
          <rect x="6" y="8" width="36" height="32" rx="13" fill="currentColor" />
          <circle cx="18" cy="22" r="3" fill="var(--c-accent-fg)" />
          <circle cx="30" cy="22" r="3" fill="var(--c-accent-fg)" />
          <path d="M18 30 A6 5 0 0 0 30 30" stroke="var(--c-accent-fg)" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </svg>
      </Link>
      <button type="button" className="jv-rail-btn on" onClick={onNew} aria-current="page" title={copy({ key: "ui.rail.new" })} data-testid="jv-rail-ask">
        <Icon>
          <path d="M21 12a8 8 0 0 1-11.5 7.2L4 20l1-4.5A8 8 0 1 1 21 12z" />
        </Icon>
        <span>{copy({ key: "ui.rail.ask" })}</span>
      </button>
      {dest("/subjects", copy({ key: "ui.rail.learn" }), <path d="M2 5h7a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H2zM22 5h-7a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h8z" />)}
      {dest("/today", copy({ key: "ui.rail.practice" }), <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />)}
      {dest(
        "/chapters",
        copy({ key: "ui.rail.progress" }),
        <>
          <circle cx="5" cy="17" r="2" />
          <circle cx="12" cy="8" r="2" />
          <circle cx="19" cy="14" r="2" />
          <path d="M6.5 15.5 10.5 9.5M13.8 9.2l3.6 3.6" />
        </>,
      )}
      <span className="jv-rail-fill" />
      <ThemeMenu />
      {signedIn ? (
        <button
          type="button"
          className="jv-rail-btn"
          data-testid="jv-rail-signout"
          onClick={() => {
            clearStudent();
            resetAnswerAccess(); // the next learner on this page is checked again, never trusted from the last one
            setSignedIn(false);
          }}
        >
          <Icon>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </Icon>
          <span>{copy({ key: "ui.rail.signout" })}</span>
        </button>
      ) : (
        <Link href="/login" className="jv-rail-btn" data-testid="jv-rail-signin">
          <Icon>
          <circle cx="12" cy="8" r="4" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </Icon>
          <span>{copy({ key: "ui.rail.signin" })}</span>
        </Link>
      )}
    </aside>
  );
}

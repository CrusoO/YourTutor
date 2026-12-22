"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { updateComfort, type ThemeChoice } from "@/lib/comfort";
import { BrandMark, ThemeIcon } from "./LandingArt";
import styles from "./Landing.module.css";

const THEMES: ReadonlyArray<readonly [ThemeChoice, string]> = [
  ["light", "Light"],
  ["dark", "Dark"],
  ["auto", "Match my device"],
];

function shownTheme(): ThemeChoice {
  const v = document.documentElement.getAttribute("data-theme");
  return v === "dark" || v === "auto" ? v : "light";
}

/** A small menu: Escape closes it and returns focus to the button, arrows move between the enabled items, a tap outside closes it. */
function PopMenu({
  button,
  label,
  testId,
  onOpen,
  children,
}: {
  button: (props: { open: boolean; toggle: () => void; ref: React.RefObject<HTMLButtonElement | null> }) => ReactNode;
  label: string;
  testId: string;
  onOpen?: () => void;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    onOpen?.();
    wrap.current?.querySelector<HTMLElement>('[role="menuitemradio"][aria-checked="true"]')?.focus();
    const away = (e: Event) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && open) {
      setOpen(false);
      trigger.current?.focus();
      return;
    }
    if (!open || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    const items = [...(wrap.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]:not(:disabled)') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]?.focus();
  };
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  return (
    <div className={styles.menuWrap} ref={wrap} onKeyDown={onKey} data-testid={testId}>
      {button({ open, toggle: () => setOpen(!open), ref: trigger })}
      {open ? (
        <div className={styles.menu} role="menu" aria-label={label}>
          {children(close)}
        </div>
      ) : null}
    </div>
  );
}

/** Light, Dark or Match my device. Only a pick here counts as a theme choice. */
function ThemeSwitch() {
  const [current, setCurrent] = useState<ThemeChoice>("light");
  const name = THEMES.find(([id]) => id === current)?.[1] ?? "Light";
  return (
    <PopMenu
      label="Theme"
      testId="landing-theme"
      onOpen={() => setCurrent(shownTheme())}
      button={({ open, toggle, ref }) => (
        <button ref={ref} type="button" className={styles.roundButton} aria-haspopup="menu" aria-expanded={open} aria-label={`Theme: ${name}. Change to light, dark or match my device`} onClick={toggle} data-testid="landing-theme-toggle">
          <ThemeIcon />
        </button>
      )}
    >
      {(close) =>
        THEMES.map(([id, text]) => (
          <button
            key={id}
            type="button"
            role="menuitemradio"
            aria-checked={current === id}
            data-testid={`landing-theme-${id}`}
            onClick={() => {
              updateComfort({ theme: id });
              setCurrent(id);
              close();
            }}
          >
            {text}
            {current === id ? <span aria-hidden="true">✓</span> : null}
          </button>
        ))
      }
    </PopMenu>
  );
}

/** One language menu. English is the only language the page speaks today; Hindi is shown as coming. */
function LanguageMenu() {
  return (
    <PopMenu
      label="Language"
      testId="landing-language"
      button={({ open, toggle, ref }) => (
        <button ref={ref} type="button" className={styles.menuButton} aria-haspopup="menu" aria-expanded={open} aria-label="Language: English" onClick={toggle}>
          English <span aria-hidden="true">▾</span>
        </button>
      )}
    >
      {(close) => (
        <>
          <button type="button" role="menuitemradio" aria-checked="true" onClick={close}>
            English <span aria-hidden="true">✓</span>
          </button>
          <button type="button" role="menuitemradio" aria-checked="false" disabled data-testid="landing-language-hi">
            हिन्दी · coming
          </button>
        </>
      )}
    </PopMenu>
  );
}

export function LandingHeader() {
  return (
    <header className={styles.header}>
      <a className={styles.brand} href="/" aria-label="Brownie home" data-testid="landing-brand">
        <BrandMark />
        Brownie
      </a>
      <nav className={styles.nav} aria-label="Main">
        <a className={`${styles.navLink} ${styles.hideOnPhone}`} href="#ways">Your way</a>
        <a className={`${styles.navLink} ${styles.hideOnPhone}`} href="#voice">The voice</a>
        <a className={`${styles.navLink} ${styles.hideOnPhone}`} href="#why">How it adapts</a>
        <ThemeSwitch />
        <LanguageMenu />
        <a className={styles.signIn} href="/login">Sign in</a>
        <a className={styles.pill} href="/brownie-chat">Ask Brownie</a>
      </nav>
    </header>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ensureDevStudent, skipLogin } from "@/lib/dev-auth";
import { DRAFT_BANNER } from "@/lib/legal-copy";
import { Brand } from "@/components/ui/brand";
import StorageNotice from "@/components/StorageNotice";
import LegalLinks from "@/components/legal/LegalLinks";
import { LandingLanguageProvider, useLandingLanguage } from "../brownie/LandingLanguage";
import { toggleTheme } from "@/lib/comfort";
import { useCopy } from "@/lib/locale";
import { ThemeIcon } from "../brownie/LandingArt";
import { signin } from "./loginCopy";
import StudentForm from "./StudentForm";
import styles from "./login.module.css";

/** English, Hindi, Nepali: the same landing-language setting the homepage uses, with 44 px targets. */
function Languages() {
  const { language, setLanguage, copy } = useLandingLanguage();
  return (
    <div className={styles.langs} role="group" aria-label={copy.hero.languageLabel}>
      {copy.hero.languageOptions.map((option) => (
        <button
          key={option.id}
          type="button"
          lang={option.id}
          aria-pressed={language === option.id}
          className={styles.lang}
          onClick={() => setLanguage(option.id as typeof language)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function ThemeSwitch() {
  const copy = useCopy();
  return (
    <button
      type="button"
      className={styles.themeButton}
      onClick={(event) => toggleTheme(event)}
      aria-label={copy.homeThemeToggle}
      title={copy.homeThemeToggle}
      data-testid="login-theme-toggle"
    >
      <ThemeIcon />
    </button>
  );
}

function LoginPageContent() {
  const router = useRouter();
  const { copy, language } = useLandingLanguage();
  const [tab, setTab] = useState<"student" | "adult">("student");

  // Login UI skipped while NEXT_PUBLIC_SKIP_LOGIN=true (dev learning-flow testing).
  useEffect(() => {
    if (!skipLogin()) return;
    ensureDevStudent()
      .then(() => router.replace("/ask"))
      .catch(() => {});
  }, [router]);

  return (
    <div className={styles.page}>
      <main className={styles.column} lang={language} data-testid="login-page">
        <div className={styles.top}>
          <Link href="/" className={styles.home} aria-label={copy.auth.homepage}>
            <Brand showName={false} />
            <span className={styles.name}>Brownie</span>
          </Link>
          <div className={styles.topRight}>
            <Languages />
            <ThemeSwitch />
          </div>
        </div>
        <section className={styles.sheet}>
          <h1 className={styles.heading}>{copy.auth.title}</h1>
          <div className={styles.tabs} role="group" aria-label={signin.who}>
            <button type="button" className={styles.tab} aria-pressed={tab === "student"} onClick={() => setTab("student")} data-testid="role-student">
              {signin.roles.student.name}
            </button>
            <button type="button" className={styles.tab} aria-pressed={tab === "adult"} onClick={() => setTab("adult")} data-testid="tab-adult">
              {signin.adult.tab}
            </button>
          </div>
          {tab === "student" ? (
            <StudentForm
              mismatch={copy.auth.loginError}
              labels={{ code: copy.auth.familyCode, pin: copy.auth.pin, submit: copy.auth.signIn }}
            />
          ) : (
            <section className={styles.panel} aria-labelledby="adult-title" data-testid="adult-panel">
              <h2 id="adult-title">{signin.adult.title}</h2>
              <p className={styles.hint}>{signin.adult.intro}</p>
              <Link href="/staff/login?as=adult" className={styles.cta} data-testid="role-adult">
                {signin.adult.cta}
              </Link>
              <p className={styles.hint}>{signin.adult.newHere}</p>
            </section>
          )}
          <div className={styles.guest}>
            <Link href="/start" className={styles.link} data-testid="try-guest">
              {copy.auth.tryAsGuest}
            </Link>
            <span className={styles.hint}>{signin.guestHint}</span>
          </div>
        </section>
        <aside className={styles.draft} role="note" aria-label={signin.draft} data-testid="draft-banner" lang="en">
          <strong>{DRAFT_BANNER}</strong>
        </aside>
        <StorageNotice />
        <div className={styles.footer}>
          <LegalLinks />
        </div>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <LandingLanguageProvider>
      <LoginPageContent />
    </LandingLanguageProvider>
  );
}

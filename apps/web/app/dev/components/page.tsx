"use client";

import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import {
  BottomTabBar,
  EmptyState,
  FeedbackCard,
  HintLadder,
  LEARN_COPY_EN as C,
  SkeletonCard,
} from "@/components/learn";
import { devToolsEnabled } from "@/lib/dev";

const TABS = [
  { id: "home", label: C.tabs.home, href: "/", icon: "home" },
  { id: "practice", label: C.tabs.practice, href: "/practice", icon: "pencil" },
  { id: "progress", label: C.tabs.progress, href: "/progress", icon: "chart" },
  { id: "lessons", label: C.tabs.lessons, href: "/lessons", icon: "book" },
] as const;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <h2 className="m-0 text-sm font-semibold uppercase tracking-wide text-muted">{title}</h2>
      {children}
    </section>
  );
}

function Showcase({ theme }: { theme: "light" | "dark" }) {
  const hintLabels = { ...C.hint, hintTitle: (n: number, t: number) => `Hint ${n} of ${t}` };
  return (
    <div
      data-theme={theme}
      data-testid={`learn-${theme}`}
      className="ui-root flex min-w-0 flex-1 flex-col gap-6 rounded-[var(--radius-card)] border border-line p-4"
      style={{ background: "var(--c-bg)" }}
    >
      <h1 className="m-0 text-xl font-semibold">{theme === "light" ? "Light" : "Dark"}</h1>

      <Section title="HintLadder">
        <HintLadder hints={["Look at the numbers that multiply to 6.", "Which pair also adds to 5?"]} labels={hintLabels} steps={<span>(x + 2)(x + 3) = 0, so x = -2 or x = -3.</span>} />
        <HintLadder hints={["One"]} labels={hintLabels} disabled />
        <HintLadder hints={["One"]} labels={hintLabels} loading />
      </Section>

      <Section title="FeedbackCard">
        <FeedbackCard variant="look-again" title={C.lookAgainTitle}>Check the sign of the middle term, then try again.</FeedbackCard>
        <FeedbackCard variant="correct" title={C.correctTitle}>Both factors multiply to 6 and add to 5.</FeedbackCard>
      </Section>

      <Section title="SkeletonCard and EmptyState">
        <SkeletonCard label={C.loading} />
        <EmptyState title="Nothing to practise yet">Pick a topic and your questions will appear here.</EmptyState>
      </Section>

      <Section title="BottomTabBar (in flow here; fixed in the app)">
        <BottomTabBar items={TABS} currentPath="/practice/3" label={C.navLabel} position="static" className="rounded-xl border" />
      </Section>
    </div>
  );
}

/** Dev only (NEXT_PUBLIC_DEV_TOOLS): every learn component and state, light and dark side by side. */
export default function LearnComponentsPreview() {
  if (!devToolsEnabled()) notFound();
  return (
    <main className="mx-auto flex max-w-[1400px] flex-col gap-4 p-3 lg:flex-row" data-testid="learn-preview">
      <Showcase theme="light" />
      <Showcase theme="dark" />
    </main>
  );
}

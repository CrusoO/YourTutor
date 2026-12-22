"use client";

import { EmptyState } from "@/components/learn/EmptyState";
import { SkeletonCard } from "@/components/learn/SkeletonCard";
import { LEARN_COPY_EN } from "@/components/learn/copy";
import { Button } from "@/components/ui/button";

/** What a route shows while it loads: a skeleton card with a spoken status. */
export function RouteLoading() {
  return (
    <main className="stack">
      <SkeletonCard label={LEARN_COPY_EN.loading} />
    </main>
  );
}

/** What a route shows when it breaks: one neutral sentence and a retry. The exception text is never shown. */
export function RouteError({ reset }: { reset: () => void }) {
  return (
    <main className="stack">
      <div role="alert">
        <EmptyState icon="alert" title={LEARN_COPY_EN.errorTitle} action={<Button onClick={reset}>{LEARN_COPY_EN.retry}</Button>} />
      </div>
    </main>
  );
}

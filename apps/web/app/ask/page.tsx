import { notFound } from "next/navigation";
import { Suspense } from "react";
import JarvisClient from "@/components/jarvis/JarvisClient";
import { jarvisEnabled } from "@/lib/flags";

function Skeleton() {
  return (
    <div aria-hidden className="mx-auto w-full max-w-[680px] space-y-3 px-4 pt-8">
      <div className="h-8 w-1/2 animate-pulse rounded-lg bg-[var(--c-surface-2)]" />
      <div className="h-40 w-full animate-pulse rounded-xl bg-[var(--c-surface-2)]" />
    </div>
  );
}

export default function AskPage() {
  if (!jarvisEnabled()) notFound();
  return (
    <Suspense fallback={<Skeleton />}>
      <JarvisClient />
    </Suspense>
  );
}

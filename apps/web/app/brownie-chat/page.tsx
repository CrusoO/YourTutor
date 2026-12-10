import { Suspense } from "react";
import { redirect } from "next/navigation";
import ChatApp from "@/components/chat/ChatApp";
import { jarvisEnabled } from "@/lib/flags";
import { groupFromSearch, topicFromSearch } from "@/lib/chat/share";

/** Skeleton shown while ChatApp hydrates. Matches the shell layout to minimise CLS. */
function ChatSkeleton() {
  return (
    <div aria-hidden className="flex h-dvh w-full overflow-hidden">
      <div className="hidden w-72 shrink-0 border-r border-[var(--c-line)] lg:block" />
      <div className="flex flex-1 flex-col items-center justify-center gap-6 px-4 pb-8 pt-16">
        <div className="w-full max-w-3xl space-y-3">
          <div className="h-8 w-1/2 animate-pulse rounded-lg bg-[var(--c-surface-2)]" />
          <div className="h-4 w-1/3 animate-pulse rounded-md bg-[var(--c-surface-2)]" />
        </div>
        <div className="h-14 w-full max-w-3xl animate-pulse rounded-xl bg-[var(--c-surface-2)]" />
      </div>
    </div>
  );
}

/**
 * With the tutor switched on there is one route, /ask. This old address goes there and keeps a shared question (?topic=...).
 * A shared group lesson (?group=CODE) is the one thing only this screen can open, so it stays here.
 */
export default async function BrownieChatPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const flat = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) if (typeof v === "string") flat.set(k, v);
  const search = `?${flat.toString()}`;
  if (jarvisEnabled() && !groupFromSearch(search)) {
    const topic = topicFromSearch(search);
    redirect(topic ? `/ask?topic=${encodeURIComponent(topic)}` : "/ask");
  }
  return (
    <Suspense fallback={<ChatSkeleton />}>
      <ChatApp />
    </Suspense>
  );
}

import { BRAND } from "@/lib/brand";
import { cn } from "@/lib/cn";

/** The product's mark (the smile, the same as the tutor and the landing page) and wordmark. The name lives in lib/brand.ts and the colours in app/tokens.css. */
export function Brand({ className, showName = true }: { className?: string; showName?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-ink", className)}>
      <svg aria-hidden="true" width="26" height="26" viewBox="0 0 40 40" focusable="false">
        <rect x="2" y="2" width="36" height="36" rx="11" fill="var(--c-accent)" />
        <circle cx="14" cy="17" r="2.8" fill="var(--c-accent-fg)" />
        <circle cx="26" cy="17" r="2.8" fill="var(--c-accent-fg)" />
        <path d="M13 25c2 3 5 4.4 7 4.4s5-1.4 7-4.4" fill="none" stroke="var(--c-accent-fg)" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
      {showName ? (
        <span className="label text-sm leading-none max-[419px]:hidden">{BRAND.name}</span>
      ) : (
        <span className="sr-only">{BRAND.name}</span>
      )}
    </span>
  );
}

import type { MouseEvent, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Icon, type IconName } from "@/components/ui/icons";
import { langProps } from "./lang";

export type TabItem = {
  id: string;
  label: string;
  href: string;
  icon: IconName;
  /** Not available yet (for example before sign-in): shown as a disabled button with the bar's lockedTitle, never as a link. */
  locked?: boolean;
  testId?: string;
};

export type BottomTabBarProps = {
  /** Four tabs: Home, Practice, Progress, Lessons (labels and hrefs come from the caller). */
  items: readonly TabItem[];
  /** The current pathname; the tab whose href equals it (or is a parent of it) is current. */
  currentPath: string;
  /** Name of the landmark, for example "Main". */
  label: string;
  /** "rail" (default) turns into a left rail from 768 px. "phone" stays a bottom bar and is hidden from 960 px, where the top bar or a rail takes over. */
  variant?: "rail" | "phone";
  /** The reason shown on a locked item. */
  lockedTitle?: string;
  testId?: string;
  /** Shown above the items on the side rail (md and up), hidden on the bottom bar: the logo link. */
  brand?: ReactNode;
  /** Optional hook for client-side navigation; call event.preventDefault() and push yourself. Default: a normal link. */
  onNavigate?: (href: string, event: MouseEvent<HTMLAnchorElement>) => void;
  /** "fixed" pins it to the screen edge (bottom on phones, left rail from 768 px); "static" lays it out in flow (previews). */
  position?: "fixed" | "static";
  lang?: string;
  className?: string;
};

/** True when `path` is `href` or below it (`/practice/3` is on the `/practice` tab; `/` matches only `/`). */
export function isCurrentTab(path: string, href: string): boolean {
  if (href === "/") return path === "/";
  return path === href || path.startsWith(href.endsWith("/") ? href : `${href}/`);
}

/**
 * Four-tab navigation: a bottom bar on phones that becomes a left rail from 768 px. No router import: it takes
 * hrefs and the current path as props. The current tab carries aria-current="page", a filled pill and bold text.
 * Targets are 56 px tall, labels 12 px or more.
 */
export function BottomTabBar({ items, currentPath, label, onNavigate, position = "fixed", variant = "rail", lockedTitle, testId, brand, lang, className }: BottomTabBarProps) {
  const phone = variant === "phone";
  return (
    <nav
      aria-label={label}
      data-testid={testId}
      {...langProps(lang)}
      className={cn(
        "z-30 border-t border-input-line bg-surface text-ink",
        !phone && "md:border-r md:border-t-0",
        phone && "min-[960px]:hidden",
        position === "fixed" && (phone ? "fixed inset-x-0 bottom-0 pb-[env(safe-area-inset-bottom)]" : "fixed inset-x-0 bottom-0 pb-[env(safe-area-inset-bottom)] md:inset-y-0 md:right-auto md:bottom-0 md:top-0 md:w-24 md:pb-0"),
        position === "static" && (phone ? "w-full" : "w-full md:w-24"),
        className,
      )}
    >
      {brand && !phone ? <div className="hidden justify-center pt-5 pb-2 md:flex">{brand}</div> : null}
      <ul className={cn("m-0 flex list-none p-0", !phone && "md:flex-col md:gap-1 md:p-2")}>
        {items.map((it) => {
          const current = isCurrentTab(currentPath, it.href);
          if (it.locked) {
            return (
              <li key={it.id} className={cn("min-w-0 flex-1", !phone && "md:flex-none")}>
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  title={lockedTitle}
                  data-testid={it.testId}
                  className={cn("flex min-h-14 w-full flex-col items-center justify-center gap-0.5 rounded-none border-0 bg-transparent px-1 py-1.5 text-xs font-medium text-muted opacity-60", !phone && "md:rounded-xl")}
                >
                  <span className="flex h-7 w-12 items-center justify-center rounded-full">
                    <Icon name={it.icon} size={20} />
                  </span>
                  <span className="max-w-full truncate">{it.label}</span>
                </button>
              </li>
            );
          }
          return (
            <li key={it.id} className={cn("min-w-0 flex-1", !phone && "md:flex-none")}>
              <a
                data-testid={it.testId}
                href={it.href}
                aria-current={current ? "page" : undefined}
                data-current={current ? "true" : "false"}
                onClick={onNavigate ? (e) => onNavigate(it.href, e) : undefined}
                className={cn(
                  "flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs no-underline",
                  "focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-[color:var(--c-focus)]",
                  !phone && "md:rounded-xl",
                  current ? "font-bold text-accent-ink" : "font-medium text-muted",
                )}
              >
                <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", current ? "bg-accent-soft" : "")}>
                  <Icon name={it.icon} size={20} />
                </span>
                <span className="max-w-full truncate">{it.label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

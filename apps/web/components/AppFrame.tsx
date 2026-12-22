"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAudience } from "@/lib/useAudience";

/** Routes that bring their own full-width layout (the new chat shell and the design gallery). */
const BARE = [/^\/$/, /^\/ask(\/|$)/, /^\/brownie-chat(\/|$)/, /^\/login(\/|$)/, /^\/brownie(\/|$)/, /^\/dev\/ui(\/|$)/, /^\/dev\/video(\/|$)/];

/**
 * The legacy phone-column wrapper for every other screen. When a screen runs inside the workspace panel
 * (a frame named "yt-embed") it fills the panel and tells the chat which page it is on, so refresh and
 * deep links return to the same place. The screens themselves are unchanged.
 */
export default function AppFrame({ children }: { children: ReactNode }) {
  const path = usePathname() ?? "/";
  useAudience(); // sets the audience attributes on <html>; school unless a device choice or grade band says otherwise
  const [embedded, setEmbedded] = useState(false);

  useEffect(() => {
    setEmbedded(window.name === "yt-embed" && window.parent !== window);
  }, []);

  useEffect(() => {
    if (!embedded) return;
    window.parent.postMessage({ type: "yt:nav", path }, window.location.origin);
  }, [embedded, path]);

  if (BARE.some((rule) => rule.test(path))) return <>{children}</>;
  return (
    <div className={embedded ? "phone embed" : "phone"}>
      {embedded ? null : (
        <nav className="st-bar" aria-label="Brownie">
          <Link href="/ask" className="st-brand" data-testid="back-to-ask">
            Brownie
          </Link>
          {[
            ["/ask", "Ask"],
            ["/subjects", "Learn"],
            ["/today", "Practice"],
            ["/chapters", "Progress"],
          ].map(([href, label]) => (
            <Link key={href} href={href} className="st-link" aria-current={path === href || path.startsWith(`${href}/`) ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
      )}
      {children}
    </div>
  );
}

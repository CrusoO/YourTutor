"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAudience } from "@/lib/useAudience";
import { hasStudentToken } from "@/lib/api";
import { BottomTabBar, type TabItem } from "@/components/learn/BottomTabBar";
import { Brand } from "@/components/ui/brand";

/** Routes that bring their own full-width layout (the new chat shell and the design gallery). */
const BARE = [/^\/$/, /^\/ask(\/|$)/, /^\/brownie-chat(\/|$)/, /^\/login(\/|$)/, /^\/brownie(\/|$)/, /^\/dev\/ui(\/|$)/, /^\/dev\/video(\/|$)/];

/** A practice session and a checkpoint have their own bottom bar, and the setup flow and staff sign-in stay distraction-free: none of them carries the navigation. */
const NO_NAV = [/^\/session(\/|$)/, /^\/checkpoints(\/|$)/, /^\/start(\/|$)/, /^\/staff\/login(\/|$)/];

const PLACES: ReadonlyArray<readonly [string, string, string, TabItem["icon"], boolean]> = [
  ["ask", "/ask", "Ask", "chat", false],
  ["learn", "/subjects", "Learn", "book", true],
  ["practice", "/today", "Practice", "pencil", true],
  ["progress", "/chapters", "Progress", "chart", true],
];

/**
 * The legacy phone-column wrapper for every other screen. When a screen runs inside the workspace panel
 * (a frame named "yt-embed") it fills the panel and tells the chat which page it is on, so refresh and
 * deep links return to the same place. The screens themselves are unchanged.
 */
export default function AppFrame({ children }: { children: ReactNode }) {
  const path = usePathname() ?? "/";
  useAudience(); // sets the audience attributes on <html>; school unless a device choice or grade band says otherwise
  const [embedded, setEmbedded] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => setSignedIn(hasStudentToken()), [path]);

  useEffect(() => {
    setEmbedded(window.name === "yt-embed" && window.parent !== window);
  }, []);

  useEffect(() => {
    if (!embedded) return;
    window.parent.postMessage({ type: "yt:nav", path }, window.location.origin);
  }, [embedded, path]);

  if (BARE.some((rule) => rule.test(path))) return <>{children}</>;
  const withNav = !embedded && !NO_NAV.some((rule) => rule.test(path));
  return (
    <div className={withNav ? "app-shell" : undefined}>
      {withNav ? (
        <BottomTabBar
          label="Main"
          testId="app-nav"
          currentPath={path}
          lockedTitle="Sign in to use this"
          brand={
            <Link href="/ask" className="app-brand" aria-label="Brownie, go to Ask" data-testid="back-to-ask">
              <Brand showName={false} />
            </Link>
          }
          items={PLACES.map(([id, href, label, icon, needsSignIn]) => ({ id, href, label, icon, locked: needsSignIn && !signedIn, testId: `nav-${id}` }))}
        />
      ) : null}
      <div className={embedded ? "phone embed" : "phone"}>{children}</div>
    </div>
  );
}

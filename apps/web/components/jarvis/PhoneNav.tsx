"use client";

import { useEffect, useState } from "react";
import { hasStudentToken } from "@/lib/api";
import { copy } from "@/lib/jarvis/copy";
import { BottomTabBar } from "@/components/learn/BottomTabBar";

/**
 * The bottom nav on a phone: the same four places (Ask, Learn, Practice, Progress) as the rail on a desktop and with the same rule: before
 * sign-in, Learn, Practice and Progress are shown as unavailable instead of pretending to work. Ask is where you are, and pressing it starts
 * a new question. It is the shared BottomTabBar in its "phone" variant, hidden from 960 px, where the rail takes over.
 */
export default function PhoneNav({ onNew }: { onNew: () => void }) {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => setSignedIn(hasStudentToken()), []);
  return (
    <BottomTabBar
      variant="phone"
      className="jv-phonenav"
      testId="jv-phonenav"
      label={copy({ key: "ui.nav.label" })}
      lockedTitle={copy({ key: "ui.rail.locked" })}
      currentPath="/ask"
      onNavigate={(href, e) => {
        if (href !== "/ask") return;
        e.preventDefault(); // you are already here: pressing Ask starts a new question, like the rail
        onNew();
      }}
      items={[
        { id: "ask", href: "/ask", label: copy({ key: "ui.rail.ask" }), icon: "chat", testId: "jv-nav-ask" },
        { id: "learn", href: "/subjects", label: copy({ key: "ui.rail.learn" }), icon: "book", locked: !signedIn, testId: "jv-nav-subjects" },
        { id: "practice", href: "/today", label: copy({ key: "ui.rail.practice" }), icon: "pencil", locked: !signedIn, testId: "jv-nav-today" },
        { id: "progress", href: "/chapters", label: copy({ key: "ui.rail.progress" }), icon: "chart", locked: !signedIn, testId: "jv-nav-chapters" },
      ]}
    />
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { hasStudentToken } from "@/lib/api";
import { copy } from "@/lib/jarvis/copy";
import { Icon, type IconName } from "@/components/ui/icons";

/**
 * The bottom nav on a phone: four equal items (Ask, Learn, Practice, Progress), the same places as the rail on a desktop and with the
 * same rule: before sign-in, Learn, Practice and Progress are shown as unavailable instead of pretending to work. Ask is where you are.
 * It is hidden from 960 px, where the rail takes over. (It does not use learn/BottomTabBar: that one turns into a left rail from 768 px
 * and has no locked state.)
 */
export default function PhoneNav({ onNew }: { onNew: () => void }) {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => setSignedIn(hasStudentToken()), []);
  const locked = copy({ key: "ui.rail.locked" });
  const item = (href: string, label: string, icon: IconName) => {
    const body = (
      <>
        <Icon name={icon} size={20} />
        <span>{label}</span>
      </>
    );
    return (
      <li key={href}>
        {signedIn ? (
          <Link href={href} data-testid={`jv-nav-${href.slice(1)}`}>
            {body}
          </Link>
        ) : (
          <button type="button" disabled title={locked} aria-disabled="true">
            {body}
          </button>
        )}
      </li>
    );
  };
  return (
    <nav className="jv-phonenav" aria-label={copy({ key: "ui.nav.label" })} data-testid="jv-phonenav">
      <ul>
        <li>
          <a
            href="/ask"
            aria-current="page"
            data-testid="jv-nav-ask"
            onClick={(e) => {
              e.preventDefault(); // you are already here: pressing Ask starts a new question, like the rail
              onNew();
            }}
          >
            <Icon name="chat" size={20} />
            <span>{copy({ key: "ui.rail.ask" })}</span>
          </a>
        </li>
        {item("/subjects", copy({ key: "ui.rail.learn" }), "book")}
        {item("/today", copy({ key: "ui.rail.practice" }), "pencil")}
        {item("/chapters", copy({ key: "ui.rail.progress" }), "chart")}
      </ul>
    </nav>
  );
}

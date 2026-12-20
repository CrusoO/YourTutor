"use client";

import { useEffect, useState } from "react";
import { copy } from "@/lib/jarvis/copy";
import { verifySignoff, type Signoff } from "@/lib/jarvis/signoff/check";

/**
 * "Reviewed by a teacher": shown only while a real teacher's sign-off still applies to the exact words of this unit. With no sign-off
 * (the default), a changed line, or a browser that cannot compute the check, it shows nothing at all.
 */
export default function SignoffBadge({ unit, verify = verifySignoff }: { unit: string; verify?: (unit: string) => Promise<Signoff | null> }) {
  const [signoff, setSignoff] = useState<Signoff | null>(null);
  useEffect(() => {
    let live = true;
    verify(unit).then(
      (s) => live && setSignoff(s),
      () => live && setSignoff(null),
    );
    return () => {
      live = false;
    };
  }, [unit, verify]);
  if (!signoff) return null;
  return (
    <p className="jv-signoff" data-testid="jv-signoff">
      <strong>{copy({ key: "ui.signoff.badge" })}</strong>
      <span>{copy({ key: "ui.signoff.when", params: { date: signoff.signed_on } })}</span>
    </p>
  );
}

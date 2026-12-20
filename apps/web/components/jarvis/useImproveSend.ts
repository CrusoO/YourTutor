"use client";

import { useEffect, useRef } from "react";
import { improveEvent } from "@/lib/jarvis/improve";
import type { Session } from "@/lib/jarvis/session-types";
import type { ImproveDeps } from "@/lib/jarvis/ui/deps";

/**
 * "Help improve Brownie": when a lesson ends, send its structured outcome once, but only if an adult has it on. The choice is read from
 * the server each time, so turning it off takes effect straight away. With no `improve` dep, nothing is read and nothing is sent.
 */
export function useImproveSend(session: Session | null, improve: ImproveDeps | undefined): void {
  const sent = useRef<Session | null>(null);
  useEffect(() => {
    const event = improveEvent(session);
    if (!improve || !event || sent.current === session) return;
    sent.current = session;
    void improve
      .status()
      .then((s) => {
        if (s.available && s.on) improve.send(event);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);
}

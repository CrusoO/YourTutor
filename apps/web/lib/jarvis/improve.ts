import type { Session } from "./session-types";

/** What one finished lesson sends when an adult has chosen "Help improve Brownie". Structured facts only: no text, no numbers, no name. */
export type ImproveEvent = { family: string; helped: boolean; correct: boolean; gap: string | null };

const ID = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,59}$/;

/**
 * The event for a lesson that has ended, or null when there is nothing worth counting (the lesson is not finished, or it was a
 * picture-only scene with no attempt). `gap` is the first mistake id seen, only if it is a plain id.
 */
export function improveEvent(session: Session | null): ImproveEvent | null {
  if (!session || session.phase !== "done") return null;
  const family = session.lesson.family;
  if (family === "scene") return null;
  const gap = session.mistakes.find((m) => ID.test(m)) ?? null;
  return { family, helped: session.helped === true, correct: session.understood === true, gap };
}

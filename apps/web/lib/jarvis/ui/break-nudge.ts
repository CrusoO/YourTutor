/**
 * A gentle nudge to rest after long use. The voice-agent research warns that a warm voice can encourage over-use, and the rules it cites
 * for assistants used by minors (California SB 243 and the like) ask for break reminders. Brownie is a school tutor, so the first nudge
 * comes sooner than those rules require and is kind, short and rare: once after a long stretch, then again only after another one.
 * Time is counted only while the screen is in view. Nothing is stored or sent.
 */
export const BREAK_AFTER_MS = 40 * 60 * 1000;
export const BREAK_AGAIN_MS = 45 * 60 * 1000;
export const BREAK_TICK_MS = 30 * 1000;

/** Whether to nudge now: `activeMs` is the time in view so far, `lastAt` when the last nudge was (null if none yet). */
export function shouldNudge(activeMs: number, lastAt: number | null): boolean {
  if (lastAt === null) return activeMs >= BREAK_AFTER_MS;
  return activeMs - lastAt >= BREAK_AGAIN_MS;
}

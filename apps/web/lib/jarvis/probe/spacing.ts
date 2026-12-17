import { FADE_DAYS, readNotes, writeNotes, type Note } from "./notebook";

/**
 * Spaced re-checks for the notebook (used when the three doors are on). A noticed idea is asked about again after 2 days, then 7,
 * then 30. Three right answers, each on its day, and the idea is sorted. A wrong answer sets it back to the 2-day step. A right
 * answer given BEFORE the check is due is practice and does not count, because getting it right the same afternoon shows
 * nothing about whether it stayed. Pure functions over the same device-only notes: no new data is kept.
 */
export const INTERVALS = [2, 7, 30] as const;
export const SPACED_STEPS = INTERVALS.length;

const day = (d: Date) => d.toISOString().slice(0, 10);
const gap = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/** How many of the three checks this idea has passed (0 to 3). */
export const stepOf = (n: Note) => Math.min(n.rightDays.length, SPACED_STEPS);
export const isSorted = (n: Note) => stepOf(n) >= SPACED_STEPS;

/** The day the next check is due: the wait for its step, counted from the last day it was properly checked. */
export function nextDueDay(n: Note): string {
  const wait = INTERVALS[Math.min(n.rightDays.length, SPACED_STEPS - 1)];
  return new Date(Date.parse(n.seen) + wait * 86_400_000).toISOString().slice(0, 10);
}
/** Whole days until the next check; 0 or less means it is due now. */
export const daysUntilDue = (n: Note, now: Date) => gap(day(now), nextDueDay(n));
export const isDue = (n: Note, now: Date) => daysUntilDue(n, now) <= 0;

/** Ideas still being worked on: not sorted, and not faded after a long time unseen. */
export const spacedActive = (notes: Note[], now: Date) => notes.filter((n) => !isSorted(n) && gap(n.seen, day(now)) <= FADE_DAYS);
export const dueNotes = (notes: Note[], now: Date) => spacedActive(notes, now).filter((n) => isDue(n, now));
/** Ideas that passed all three checks (kept so the learner can see the progress). */
export const sortedNotes = (notes: Note[]) => notes.filter(isSorted);

/** Record one check. Returns what happened so the screen can say it honestly. */
export function recordSpacedCheck(store: Parameters<typeof readNotes>[0] & { setItem(k: string, v: string): void }, gapId: string, correct: boolean, now: Date) {
  const notes = readNotes(store);
  const n = notes.find((x) => x.gap === gapId);
  let counted = false;
  if (n) {
    if (!correct) {
      n.rightDays = [];
      n.seen = day(now);
    } else if (isDue(n, now)) {
      n.rightDays.push(day(now));
      n.seen = day(now);
      counted = true;
    }
  }
  writeNotes(store, notes);
  return { notes, counted, step: n ? stepOf(n) : 0, sorted: n ? isSorted(n) : false, daysLeft: n ? daysUntilDue(n, now) : 0 };
}

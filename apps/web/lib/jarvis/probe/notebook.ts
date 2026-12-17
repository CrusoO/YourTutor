/**
 * Brownie's notebook: what the learner agreed to keep, on this device only (never sent anywhere). A note is only a gap id and
 * two dates, so there is no free text and nothing about the person; the words shown come from our own gap list. The learner can
 * see every note and delete any of them. A note fades after 45 days unseen, and ends after correct answers on two different days.
 */
export const NOTEBOOK_KEY = "yt_jarvis_notebook";
export const FADE_DAYS = 45;
export const DAYS_TO_RESOLVE = 2;

export interface Note {
  gap: string;
  since: string; // YYYY-MM-DD
  seen: string; // last day it was met
  rightDays: string[]; // different days it was answered correctly
}
interface Store {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

const day = (d: Date) => d.toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export function readNotes(store: Store): Note[] {
  try {
    const raw = JSON.parse(store.getItem(NOTEBOOK_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((n): n is Note => typeof n?.gap === "string" && typeof n?.since === "string" && typeof n?.seen === "string" && Array.isArray(n?.rightDays));
  } catch {
    return [];
  }
}
export function writeNotes(store: Store, notes: Note[]): Note[] {
  try {
    store.setItem(NOTEBOOK_KEY, JSON.stringify(notes));
  } catch {
    /* storage blocked: the notes then last this visit only */
  }
  return notes;
}

/** Notes still worth acting on: not faded, not already settled. */
export function activeNotes(notes: Note[], now: Date): Note[] {
  return notes.filter((n) => n.rightDays.length < DAYS_TO_RESOLVE && daysBetween(n.seen, day(now)) <= FADE_DAYS);
}

/** Keep these gaps (the learner said yes). A gap already kept is refreshed, not doubled. */
export function addNotes(store: Store, gaps: string[], now: Date): Note[] {
  const notes = readNotes(store);
  for (const g of gaps) {
    const have = notes.find((n) => n.gap === g);
    if (have) {
      have.seen = day(now);
      have.rightDays = [];
    } else notes.push({ gap: g, since: day(now), seen: day(now), rightDays: [] });
  }
  return writeNotes(store, notes);
}

/** The result of a quick check: right on a new day moves it toward settled; wrong sets it back. */
export function recordCheck(store: Store, gap: string, correct: boolean, now: Date): Note[] {
  const notes = readNotes(store);
  const n = notes.find((x) => x.gap === gap);
  if (n) {
    n.seen = day(now);
    if (!correct) n.rightDays = [];
    else if (!n.rightDays.includes(day(now))) n.rightDays.push(day(now));
  }
  return writeNotes(store, notes);
}

export function forget(store: Store, gap: string): Note[] {
  return writeNotes(store, readNotes(store).filter((n) => n.gap !== gap));
}
export function forgetAll(store: Store): Note[] {
  return writeNotes(store, []);
}

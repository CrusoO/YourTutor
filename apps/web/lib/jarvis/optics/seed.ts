import { jarvisConfrontEnabled, jarvisRecheckEnabled } from "@/lib/flags";
import type { Lesson } from "../types";
import { activeNotes, type Note } from "../probe/notebook";
import { opticsMistakeFor } from "../probe/optics-gaps";
import { NOTHING_ID, expectedZones } from "./regions";
import { contextOf } from "./solve";

/**
 * Which misconception a lesson should start from, because a note kept on this device says the learner held it before. Pure: the notes are
 * passed in, nothing is read or sent here. The lesson then opens on the confront step ("Last time you thought ...") instead of asking for a
 * guess first. It applies only where it is true and useful: a concave-mirror lesson whose image is real (so "behind the mirror" and
 * "between P and F" are both wrong for this object), and only for a note not yet answered right on any day, not settled and not faded.
 */
export function seedFor(lesson: Lesson, notes: Note[], now: Date): string | null {
  if (!jarvisConfrontEnabled() || !jarvisRecheckEnabled()) return null;
  if (lesson.id !== "optics.mirror_conv") return null;
  const ctx = contextOf(lesson.problem);
  const expected = expectedZones(ctx.variant, ctx.f, ctx.u);
  if (expected[0] === NOTHING_ID || expected.includes("behind")) return null; // no image, or an image that really is behind the mirror
  for (const n of activeNotes(notes, now)) {
    if (n.rightDays.length > 0) continue;
    const mis = opticsMistakeFor(n.gap);
    if (!mis) continue;
    const zone = mis === "JV.MIRROR.IMAGE_BEHIND" ? "behind" : "pf";
    if (lesson.steps.some((s) => s.id === `confront.${zone}`)) return mis;
  }
  return null;
}

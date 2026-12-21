import manifestJson from "./manifest.json";
import { OPTICS_UNIT_ID, opticsUnitLines } from "./optics-unit";
import { UNIT_ID, fingerprint, stampOf, unitLines, type UnitLine } from "./unit";

/** The lines of each unit that can carry a sign-off, built fresh so a changed line changes the stamp. */
const UNITS: Record<string, () => UnitLine[]> = { [UNIT_ID]: unitLines, [OPTICS_UNIT_ID]: opticsUnitLines };

/** A real teacher's sign-off for one unit: the stamp of the lines they reviewed, who they are, and when. Added by hand, only after a review. */
export interface Signoff {
  stamp: string;
  reviewer: string;
  role: string;
  signed_on: string;
}

export type Manifest = Record<string, Signoff | null>;

const STAMP = /^[0-9a-f]{16}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A well-formed sign-off, or null. A half-filled entry is never treated as a sign-off. */
export function wellFormed(entry: unknown): Signoff | null {
  if (!entry || typeof entry !== "object") return null;
  const e = entry as Record<string, unknown>;
  const ok =
    typeof e.stamp === "string" && STAMP.test(e.stamp) &&
    typeof e.reviewer === "string" && e.reviewer.trim().length > 0 &&
    typeof e.role === "string" && e.role.trim().length > 0 &&
    typeof e.signed_on === "string" && DAY.test(e.signed_on);
  return ok ? (e as unknown as Signoff) : null;
}

/**
 * The sign-off for a unit, only while it still applies: there is a well-formed entry, and the stamp of the unit's CURRENT lines is the
 * one the teacher reviewed. Edit any line and this returns null, so the "Reviewed by a teacher" label disappears by itself.
 */
export async function verifySignoff(
  unit: string,
  manifest: Manifest = manifestJson as Manifest,
  lines?: readonly UnitLine[],
): Promise<Signoff | null> {
  const entry = wellFormed(manifest[unit]);
  if (!entry) return null;
  const build = UNITS[unit];
  if (!lines && !build) return null; // a unit with no known lines can never be verified
  lines ??= build();
  const hex = await fingerprint(lines);
  return hex !== null && stampOf(hex) === entry.stamp ? entry : null;
}

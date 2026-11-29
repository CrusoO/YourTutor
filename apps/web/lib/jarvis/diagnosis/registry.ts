import type { MisconceptionId, SkillId, Say } from "../types";
import { GENERAL_MISCONCEPTIONS, GENERAL_SKILLS } from "./general";
import { OPTICS_MISCONCEPTIONS, OPTICS_SKILLS } from "./optics";

/** One closed list of skills and mistakes. A model may only choose from this list; code rejects anything else. */
export const SKILLS: Record<SkillId, Say> = { ...GENERAL_SKILLS, ...OPTICS_SKILLS };
export const MISCONCEPTIONS: Record<MisconceptionId, { say: Say; skill: SkillId }> = {
  ...GENERAL_MISCONCEPTIONS,
  ...OPTICS_MISCONCEPTIONS,
};

export function isKnownMisconception(id: string): boolean {
  return id in MISCONCEPTIONS;
}

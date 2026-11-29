import type { MisconceptionId, SkillId, Say } from "../types";

/** Skills and mistakes for mirrors and lenses. Owned by the optics builder. The text lives in copy.optics.en.ts. */
export const SK_WHERE: SkillId = "JV.OPT.IMAGE_WHERE";
export const SK_RAY: SkillId = "JV.OPT.PARALLEL_RAY";
export const SK_SIZE: SkillId = "JV.OPT.IMAGE_SIZE";
export const SK_FORMULA: SkillId = "JV.OPT.FORMULA";

const s = (key: string): Say => ({ key });

export const OPTICS_SKILLS: Record<SkillId, Say> = {
  [SK_WHERE]: s("optics.skill.where"),
  [SK_RAY]: s("optics.skill.ray"),
  [SK_SIZE]: s("optics.skill.size"),
  [SK_FORMULA]: s("optics.skill.formula"),
};

const m = (id: string, skill: SkillId): [MisconceptionId, { say: Say; skill: SkillId }] => [id, { say: s(`optics.mis.${id}`), skill }];

export const OPTICS_MISCONCEPTIONS: Record<MisconceptionId, { say: Say; skill: SkillId }> = Object.fromEntries([
  // where the image forms
  m("JV.OPT.NO_IMAGE_EXPECTED", SK_WHERE),
  m("JV.OPT.IMAGE_AT_FOCUS", SK_WHERE),
  m("JV.MIRROR.IMAGE_BEHIND", SK_WHERE),
  m("JV.MIRROR.IMAGE_NEAR_POLE", SK_WHERE),
  m("JV.MIRROR.IMAGE_BETWEEN_F_C", SK_WHERE),
  m("JV.MIRROR.IMAGE_BEYOND_C", SK_WHERE),
  m("JV.MIRROR.REAL_FOR_CLOSE_OBJECT", SK_WHERE),
  m("JV.MIRROR.CONVEX_REAL_IMAGE", SK_WHERE),
  m("JV.MIRROR.CONVEX_IMAGE_BEYOND_F", SK_WHERE),
  m("JV.LENS.IMAGE_SAME_SIDE", SK_WHERE),
  m("JV.LENS.IMAGE_NEAR_LENS", SK_WHERE),
  m("JV.LENS.IMAGE_BETWEEN_F_2F", SK_WHERE),
  m("JV.LENS.IMAGE_BEYOND_2F", SK_WHERE),
  m("JV.LENS.REAL_FOR_CLOSE_OBJECT", SK_WHERE),
  m("JV.LENS.DIVERGING_REAL_IMAGE", SK_WHERE),
  m("JV.LENS.DIVERGING_IMAGE_BEYOND_F", SK_WHERE),
  // the ray that arrives parallel to the axis
  m("JV.RAY.RETRACES", SK_RAY),
  m("JV.RAY.NO_BEND", SK_RAY),
  m("JV.RAY.BENDS_AWAY", SK_RAY),
  m("JV.RAY.DIVERGING_CONVERGES", SK_RAY),
  // working with the formula
  m("JV.OPT.SIGN_FLIPPED", SK_FORMULA),
  m("JV.OPT.NOT_INVERTED", SK_FORMULA),
]);

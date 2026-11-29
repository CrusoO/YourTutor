import type { MisconceptionId, SkillId, Say } from "../types";

const s = (key: string): Say => ({ key });

/** Skills and mistakes for formula and equation problems. Owned by the core builder. Text lives in copy.core.en.ts. */
export const GENERAL_SKILLS: Record<SkillId, Say> = {
  "JV.GEN.FORMULA_USE": s("core.skill.formula_use"),
  "JV.GEN.UNITS": s("core.skill.units"),
  "JV.GEN.RATIO": s("core.skill.ratio"),
  "JV.GEN.ARITHMETIC": s("core.skill.arithmetic"),
  "JV.GEN.EXPLORE_RELATION": s("core.skill.explore_relation"),
  "JV.GEN.EQ_BALANCE": s("core.skill.eq_balance"),
  "JV.GEN.EQ_SIGNS": s("core.skill.eq_signs"),
  "JV.GEN.EQ_ROOTS": s("core.skill.eq_roots"),
  "JV.GEN.EQ_CHECK": s("core.skill.eq_check"),
};

export const GENERAL_MISCONCEPTIONS: Record<MisconceptionId, { say: Say; skill: SkillId }> = {
  "JV.GEN.UNIT_SLIP": { say: s("core.mis.unit_slip"), skill: "JV.GEN.UNITS" },
  "JV.GEN.NO_CONVERT": { say: s("core.mis.no_convert"), skill: "JV.GEN.UNITS" },
  "JV.GEN.INVERTED": { say: s("core.mis.inverted"), skill: "JV.GEN.RATIO" },
  "JV.GEN.SWAPPED_ROLES": { say: s("core.mis.swapped_roles"), skill: "JV.GEN.FORMULA_USE" },
  "JV.GEN.WRONG_OPERATION": { say: s("core.mis.wrong_operation"), skill: "JV.GEN.FORMULA_USE" },
  "JV.GEN.FACTOR_OF_TWO": { say: s("core.mis.factor_of_two"), skill: "JV.GEN.FORMULA_USE" },
  "JV.GEN.POWER_SLIP": { say: s("core.mis.power_slip"), skill: "JV.GEN.FORMULA_USE" },
  "JV.GEN.SIGN_ERROR": { say: s("core.mis.sign_error"), skill: "JV.GEN.EQ_SIGNS" },
  "JV.GEN.ARITH_SLIP": { say: s("core.mis.arith_slip"), skill: "JV.GEN.ARITHMETIC" },
  "JV.GEN.NO_DIVIDE": { say: s("core.mis.no_divide"), skill: "JV.GEN.EQ_BALANCE" },
  "JV.GEN.EQ_WRONG_INVERSE": { say: s("core.mis.eq_wrong_inverse"), skill: "JV.GEN.EQ_BALANCE" },
  "JV.GEN.ONE_ROOT": { say: s("core.mis.one_root"), skill: "JV.GEN.EQ_ROOTS" },
  "JV.GEN.SWAPPED_UNKNOWN": { say: s("core.mis.swapped_unknown"), skill: "JV.GEN.EQ_CHECK" },
};

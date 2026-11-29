import type { Diagnosis, Lesson } from "../types";
import { OPTICS_MISCONCEPTIONS, SK_WHERE } from "../diagnosis/optics";
import { expectedZones, predictMisconception, rayCorrect, rayMisconception } from "./regions";
import { contextOf } from "./solve";

function withMis(skill: string, correct: boolean, misconception: string | undefined): Diagnosis {
  const d: Diagnosis = { correct, skill };
  if (misconception && misconception in OPTICS_MISCONCEPTIONS) {
    d.misconception = misconception;
    d.feedback = OPTICS_MISCONCEPTIONS[misconception].say;
  }
  return d;
}

/** Grade one decision of an optics lesson. Pure: the same lesson, step and answer always give the same diagnosis. */
export function diagnoseOptics(lesson: Lesson, stepId: string, answer: string | number): Diagnosis {
  const step = lesson.steps.find((s) => s.id === stepId);
  if (!step) throw new Error(`unknown step ${stepId}`);
  const ctx = contextOf(lesson.problem);
  switch (step.kind) {
    case "predict": {
      const chosen = String(answer);
      const expected = expectedZones(ctx.variant, ctx.f, ctx.u);
      const mis = predictMisconception(ctx.variant, expected, chosen);
      return withMis(step.skill, expected.includes(chosen), mis);
    }
    case "test": {
      const chosen = String(answer);
      return withMis(step.skill, chosen === rayCorrect(ctx.variant), rayMisconception(ctx.variant, chosen));
    }
    case "attempt": {
      const target = ctx.unknown === "u" ? ctx.u : ctx.f;
      const a = Number(answer);
      if (!Number.isFinite(a)) return { correct: false, skill: step.skill };
      const tol = 0.02 * Math.abs(target) + 1e-12;
      if (Math.abs(a - target) <= tol) return { correct: true, skill: step.skill };
      let mis: string | undefined;
      if (Math.abs(a + target) <= tol) mis = "JV.OPT.SIGN_FLIPPED";
      else {
        const aDisp = a / step.scale;
        const tDisp = target / step.scale;
        if (tDisp !== 0 && Math.abs(aDisp - 1 / tDisp) <= 0.02 * Math.abs(1 / tDisp)) mis = "JV.OPT.NOT_INVERTED";
      }
      return withMis(step.skill, false, mis);
    }
    default:
      return { correct: true, skill: SK_WHERE };
  }
}

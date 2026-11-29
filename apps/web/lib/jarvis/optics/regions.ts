import { FOCUS_TOL, TWO_F_TOL, type Variant } from "./math";

/** Where the image can form, by device. Zone ids are the Choice ids of the predict step and the Zone ids on the figure. */
export const NOTHING_ID = "none";

export const ZONE_IDS: Record<Variant, string[]> = {
  mirror_conv: ["behind", "PF", "FC", "beyond"], // behind the mirror, pole to F, F to C, beyond C
  mirror_div: ["front", "behindPF", "behindFar"], // in front, behind between pole and F, behind beyond F
  lens_conv: ["same", "lensF", "F2F", "beyond2F"], // object side, lens to F (far side), F to 2F, beyond 2F
  lens_div: ["farSide", "nearLens", "beyondF"], // far side, object side lens to F, object side beyond F
};

/** The zone ids a correct prediction may use ([NOTHING_ID] when no image forms; two ids when the image sits at C / 2F). */
export function expectedZones(variant: Variant, f: number, u: number): string[] {
  if (variant === "mirror_div") return ["behindPF"];
  if (variant === "lens_div") return ["nearLens"];
  const none = Math.abs(u - f) <= FOCUS_TOL * f;
  if (none) return [NOTHING_ID];
  const mirror = variant === "mirror_conv";
  const virt = mirror ? "behind" : "same";
  const farZone = mirror ? "beyond" : "beyond2F"; // image beyond C / 2F (object between F and 2F)
  const midZone = mirror ? "FC" : "F2F"; // image between F and C / 2F (object beyond 2F)
  if (u < f) return [virt];
  if (Math.abs(u - 2 * f) <= TWO_F_TOL * 2 * f) return [midZone, farZone];
  return u > 2 * f ? [midZone] : [farZone];
}

/** The misconception shown by a wrong prediction, or undefined when the choice is accepted. */
export function predictMisconception(variant: Variant, expected: string[], chosen: string): string | undefined {
  if (expected.includes(chosen)) return undefined;
  const noImage = expected[0] === NOTHING_ID;
  if (chosen === NOTHING_ID) return "JV.OPT.NO_IMAGE_EXPECTED";
  if (noImage) return "JV.OPT.IMAGE_AT_FOCUS";
  switch (variant) {
    case "mirror_conv":
      if (expected[0] === "behind") return "JV.MIRROR.REAL_FOR_CLOSE_OBJECT";
      return { behind: "JV.MIRROR.IMAGE_BEHIND", PF: "JV.MIRROR.IMAGE_NEAR_POLE", FC: "JV.MIRROR.IMAGE_BETWEEN_F_C", beyond: "JV.MIRROR.IMAGE_BEYOND_C" }[chosen];
    case "lens_conv":
      if (expected[0] === "same") return "JV.LENS.REAL_FOR_CLOSE_OBJECT";
      return { same: "JV.LENS.IMAGE_SAME_SIDE", lensF: "JV.LENS.IMAGE_NEAR_LENS", F2F: "JV.LENS.IMAGE_BETWEEN_F_2F", beyond2F: "JV.LENS.IMAGE_BEYOND_2F" }[chosen];
    case "mirror_div":
      return { front: "JV.MIRROR.CONVEX_REAL_IMAGE", behindFar: "JV.MIRROR.CONVEX_IMAGE_BEYOND_F" }[chosen];
    case "lens_div":
      return { farSide: "JV.LENS.DIVERGING_REAL_IMAGE", beyondF: "JV.LENS.DIVERGING_IMAGE_BEYOND_F" }[chosen];
  }
}

/** Ray test: where does the ray that arrives parallel to the axis go next? */
export const RAY_CHOICES: Record<Variant, string[]> = {
  mirror_conv: ["through_f", "back", "parallel"],
  mirror_div: ["from_f", "through_f", "back", "parallel"],
  lens_conv: ["through_f", "away", "parallel"],
  lens_div: ["from_f", "through_f", "parallel"],
};

export function rayCorrect(variant: Variant): string {
  return variant.endsWith("_conv") ? "through_f" : "from_f";
}

export function rayMisconception(variant: Variant, chosen: string): string | undefined {
  if (chosen === rayCorrect(variant)) return undefined;
  if (chosen === "back") return "JV.RAY.RETRACES";
  if (chosen === "parallel") return "JV.RAY.NO_BEND";
  if (chosen === "away") return "JV.RAY.BENDS_AWAY";
  if (chosen === "through_f") return "JV.RAY.DIVERGING_CONVERGES";
  return undefined;
}

import { EQ_GAPS, eqTwinFor } from "./level-eq";
import { OPTICS_GAPS, opticsTwinFor } from "./optics-gaps";
import { GAPS as LIGHT_GAPS, twinFor as lightTwinFor, type Gap, type ProbeQuestion } from "./light10";

/** Every slip Brownie can note on this device, from every check, and the quick-check question for each. */
export const ALL_GAPS: Record<string, Gap> = { ...LIGHT_GAPS, ...EQ_GAPS, ...OPTICS_GAPS };
export const twinForAny = (gapId: string): ProbeQuestion | null => lightTwinFor(gapId) ?? eqTwinFor(gapId) ?? opticsTwinFor(gapId);

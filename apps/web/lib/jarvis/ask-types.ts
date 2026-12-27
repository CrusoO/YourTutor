/**
 * The one door out of the device for an idea question ("what is organic chemistry", "why is the sky blue").
 * It is only ever called after the learner taps an explicit "Ask Brownie" button next to a visible notice, never
 * automatically, and never for a problem the device can solve itself. The answer is words only: any drawing or number
 * still comes from the device's own checked figures.
 */
import type { Helpline } from "@/lib/api";

export type AskResult =
  | { ok: true; text: string; label: string } // `label` is the plain note shown with the answer, e.g. that it was written by a model and is not checked by code
  | { ok: false; reason: "disabled" | "consent" | "limit" | "error" }
  | { ok: false; reason: "said"; message: string; helplines?: Helpline[] }; // a distress or paused reply: the server's own words and the lines it sent

export type AskFn = (question: string) => Promise<AskResult>;

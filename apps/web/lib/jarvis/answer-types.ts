import type { Helpline } from "@/lib/api";

/**
 * What the answer lane returns (ADR 0006). Teaching style is "ask before telling": `nudge` is shown first, and `answer`, `steps` and
 * `checkQuestion` only when the learner taps "Show the answer". Every number in `answer` and `steps` was computed by the server's own
 * code. When `unchecked` is true the numbers could not be checked: `answer` is empty and only the set-up steps (no numbers) come back.
 */
export interface AnswerStep {
  say: string;
  /** The value our code computed for this step, e.g. "3 A". Null when the step has no number. */
  value: string | null;
  /** The sum as our code ran it, e.g. "4 ohm + 6 ohm = 10 ohm", so a wrong set-up can be seen and reported. Null when the step has no calculation. */
  setup?: string | null;
}

export interface AnswerData {
  nudge: string;
  answer: string;
  steps: AnswerStep[];
  checkQuestion: string | null;
  followUps: string[];
  /** A short topic phrase, used on this device only. */
  topic: string | null;
  unchecked: boolean;
}

export type AnswerResult =
  | { ok: true; data: AnswerData }
  | {
      ok: false;
      reason: "disabled" | "signup" | "agreement" | "limit" | "scope" | "said" | "error";
      message?: string;
      /** The support lines the server sent with a distress or paused reply ("call one of the helplines below"): shown with the message. */
      helplines?: Helpline[];
    };

export type AnswerLevel = "new" | "shaky" | "getting_there" | "strong";
export type AnswerStyle = "steps" | "simple" | "short";

/** The reason codes for "Report a mistake" (the server accepts exactly these; there is no free text). */
export type ReportReason = "wrong_number" | "wrong_idea" | "confusing" | "off_topic" | "other";
export const REPORT_REASONS: ReportReason[] = ["wrong_number", "wrong_idea", "confusing", "off_topic", "other"];
export type ReportFn = (reason: ReportReason) => Promise<boolean>;

export type AnswerFn = (question: string, opts?: { level?: AnswerLevel; style?: AnswerStyle }) => Promise<AnswerResult>;

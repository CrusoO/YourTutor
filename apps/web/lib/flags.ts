/** Feature flags read from the build environment. Off unless the variable is exactly "true". */

/** The microphone button. Off until voice input exists; the button used to do nothing. */
export function voiceEnabled(): boolean {
  return process.env.NEXT_PUBLIC_VOICE_ENABLED === "true";
}

/**
 * The on-device maths doubt card in the Ask Brownie composer (ADR 0005, Stage 0). Nothing leaves the device.
 * Off in production unless NEXT_PUBLIC_DOUBT_DEVICE is exactly "true"; on by default only in `next dev`; a preview
 * build turns it on by setting the variable. "false" always wins.
 */
export function doubtDeviceEnabled(): boolean {
  const v = process.env.NEXT_PUBLIC_DOUBT_DEVICE;
  if (v === "true") return true;
  if (v === "false") return false;
  return process.env.NODE_ENV === "development";
}

/**
 * The optional server check on the doubt card (ADR 0005, Stage 2): a confirmed, structured expression goes to
 * `POST /doubt/solve` after an explicit tap, only for a learner whose guardian granted `math_check`. Off unless the
 * variable is exactly "true" (and the API has SCOPE_MATH_CHECK_ENABLED on). Needs the device doubt card too.
 */
export function doubtServerEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DOUBT_SERVER === "true";
}

/**
 * Quick start: the first visit asks only class and subject, then goes straight to one question. On unless
 * NEXT_PUBLIC_QUICK_START_ENABLED is exactly "false", which restores the full setup (class, state, board, medium, subject).
 */
export function quickStartEnabled(): boolean {
  return process.env.NEXT_PUBLIC_QUICK_START_ENABLED !== "false";
}

/**
 * "Show my week" on the Today page: seven dots, Monday to Sunday, kept on the device only. Off unless the variable is
 * exactly "true", and even then the student must switch it on themselves.
 */
export function weekDotsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_WEEK_DOTS === "true";
}

/**
 * Practice loop, slice 1: a "Show your working" panel on quadratics practice questions, with a step-by-step check
 * (`POST /practice/check-steps`, needs STEP_CHECK_ENABLED and the math_check scope on the API). Off unless the variable
 * is exactly "true".
 */
export function stepEntryEnabled(): boolean {
  return process.env.NEXT_PUBLIC_STEP_ENTRY === "true";
}

/**
 * The reviewer desk on the staff review screen (one question at a time, five checks, per-question fix notes) and the
 * admin invite page. Off unless the variable is exactly "true"; the API must have REVIEWER_DESK_ENABLED on as well.
 */
export function reviewerDeskEnabled(): boolean {
  return process.env.NEXT_PUBLIC_REVIEWER_DESK === "true";
}

/**
 * The guided tutor ("Jarvis"): type any problem, Brownie reads it on the device, finds where you go wrong, and teaches with
 * voice, drawings and figures you can move. THE MASTER SWITCH: set NEXT_PUBLIC_JARVIS_ENABLED to exactly "false" and the
 * whole feature disappears (the page 404s and no entry point shows). Off in production unless exactly "true"; on by default
 * only in `next dev`. Everything below is also off when this is off.
 */
export function jarvisEnabled(): boolean {
  const v = process.env.NEXT_PUBLIC_JARVIS_ENABLED;
  if (v === "true") return true;
  if (v === "false") return false;
  return process.env.NODE_ENV === "development";
}

/**
 * THE VOICE SWITCH: spoken lines (the browser's own voice) AND the microphone. Set NEXT_PUBLIC_JARVIS_VOICE to exactly "false" and
 * every voice control disappears from the guided tutor (no speaker, no microphone, no captions toggle); the conversation is text only.
 * On with the master switch otherwise.
 */
export function jarvisVoiceEnabled(): boolean {
  return jarvisEnabled() && process.env.NEXT_PUBLIC_JARVIS_VOICE !== "false";
}

/**
 * Speaking to the guided tutor with the browser's speech recognition (the microphone). On in `next dev`; in production off
 * unless exactly "true", and "false" always wins. The browser may send the audio to its maker, so the screen asks once
 * before the first use. The transcript only fills the message box; it is read on the device like typed text.
 */
export function jarvisListenEnabled(): boolean {
  if (!jarvisVoiceEnabled()) return false;
  const v = process.env.NEXT_PUBLIC_JARVIS_LISTEN;
  if (v === "true") return true;
  if (v === "false") return false;
  return process.env.NODE_ENV === "development";
}

/**
 * Brownie's natural on-device voice (English). Needs the voice switch. On in `next dev`; in production off unless exactly "true",
 * and "false" always wins. It is offered only on devices likely to run it (see `neuralCapable`), after the learner agrees to a
 * one-time download, and only used when a speed check shows it is fast enough. Otherwise the browser voice speaks.
 */
export function jarvisNeuralVoiceEnabled(): boolean {
  if (!jarvisVoiceEnabled()) return false;
  const v = process.env.NEXT_PUBLIC_JARVIS_NEURAL_VOICE;
  if (v === "true") return true;
  if (v === "false") return false;
  return process.env.NODE_ENV === "development";
}

/**
 * Brownie's AI for questions the device cannot answer: the answer lane (POST /explain/answer), the older tap-to-ask button and the model-drawn
 * picture all need this. Off unless exactly "true". The server has its own switches (EXPLAIN_ENABLED, EXPLAIN_ANSWER_ENABLED).
 */
export function jarvisModelEnabled(): boolean {
  return jarvisEnabled() && (process.env.NEXT_PUBLIC_JARVIS_MODEL === "true" || jarvisDemoEnabled());
}

/** A live spoken conversation with Brownie's AI (one turn: what was said plus what is on screen). Off unless exactly "true". */
export function jarvisConverseEnabled(): boolean {
  return jarvisEnabled() && process.env.NEXT_PUBLIC_JARVIS_CONVERSE === "true";
}

/**
 * Demo mode: tries the idea-question flow with a fixed example reply (one question about vaccines), no model and no key. The
 * screen says it is a demo. Off unless exactly "true"; never on by default, not even in `next dev`.
 */
export function jarvisDemoEnabled(): boolean {
  return jarvisEnabled() && process.env.NEXT_PUBLIC_JARVIS_DEMO === "true";
}

/**
 * The three doors on the guided tutor's home screen: "I'm stuck on a question", "Learn a topic", "Check-ins". Off unless exactly "true";
 * never on by default, not even in `next dev`. When off, the home screen keeps its three cards.
 */
export function jarvisDoorsEnabled(): boolean {
  return jarvisEnabled() && process.env.NEXT_PUBLIC_JARVIS_DOORS === "true";
}

/**
 * "Help improve Brownie": an adult who is signed in may choose to send anonymous practice outcomes (no id, no text). Off unless exactly
 * "true"; the server has its own switch and refuses anyone not recorded as an adult. When off, nothing about it is shown or sent.
 */
export function jarvisImproveEnabled(): boolean {
  return jarvisEnabled() && process.env.NEXT_PUBLIC_JARVIS_IMPROVE === "true";
}

/**
 * The "confront" step of the concave-mirror lesson: after a learner picks "behind the mirror" or "between P and F" wrongly, Brownie draws
 * that guess on the picture (marked "?" and "your guess"), follows the two real rays to show neither reaches it, then shows the true
 * picture; the lesson still ends with a check using new numbers. Off unless exactly "true" (and the guided tutor is on). When off, the
 * lessons are exactly as before, and so is the teacher sign-off stamp.
 */
export function jarvisConfrontEnabled(): boolean {
  return jarvisEnabled() && process.env.NEXT_PUBLIC_JARVIS_CONFRONT === "true";
}

/**
 * Re-checks for the concave-mirror mistakes: when a lesson ends having shown "behind the mirror" or "between P and F", Brownie keeps a note
 * of it on this device (the notebook), so a quick question with new numbers can follow on a later day. Nothing is sent. Off unless exactly "true".
 */
export function jarvisRecheckEnabled(): boolean {
  return jarvisEnabled() && process.env.NEXT_PUBLIC_JARVIS_RECHECK === "true";
}

/**
 * Hindi for the mirrors-and-lenses lesson (a DRAFT, written by a model, not yet read by a teacher). With this on, the More menu offers a
 * Hindi switch; the choice stays on the device. There is no Hindi voice yet, so Brownie is silent in Hindi. Off unless exactly "true".
 */
export function jarvisHindiEnabled(): boolean {
  return jarvisEnabled() && process.env.NEXT_PUBLIC_JARVIS_HI === "true";
}

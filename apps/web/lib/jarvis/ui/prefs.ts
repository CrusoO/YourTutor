/** Per-device switches only (never anything typed). Storage can be blocked: every call is guarded. */
export const TUTOR_ON_KEY = "yt_jarvis_on";
/** A learner asked for slower speech; kept on the device only. */
export const PACE_KEY = "yt_jarvis_slow";
export const SLOW_RATE = 0.8;
/** The learner's answer to the microphone notice: "1" Continue, "0" Not now. Unset until they choose. */
/**
 * Voice replies are on by default. This is for a choice the learner made on purpose with the on-screen switch; a spoken or typed command only
 * changes it for this visit. (The old key, "yt_jarvis_voice", could be switched off by a word the microphone mis-heard, and then stayed off.)
 */
export const VOICE_KEY = "yt_jarvis_voice_pref";
/** Which language the microphone listens for: "en" or "hi". */
export const MIC_LANG_KEY = "yt_jarvis_mic_lang";
/** The learner's answer to the natural-voice download offer: "1" Download, "0" Not now. Unset until they choose. */
export const NEURAL_KEY = "yt_jarvis_neural";
/** The learner's answer to the on-device listening offer: "1" Download, "0" Not now. Unset until they choose. */
export const LOCAL_LISTEN_KEY = "yt_jarvis_local_listen";
export const MIC_OK_KEY = "yt_jarvis_mic_ok";
/** The answer to the notice about the made-to-order voice: "1" Yes, "0" No thanks. Unset until chosen. */
export const LIVE_VOICE_KEY = "yt_jarvis_live_voice";
/** The answer to the notice about talking with Brownie's AI: "1" Yes, "0" No thanks. Unset until chosen. */
/** Which voice the learner picked for Brownie: "female" or "male". Kept on the device only. */
export const VOICE_GENDER_KEY = "yt_jarvis_voice_gender";
export type VoiceGender = "female" | "male";
export function readGender(): VoiceGender | null {
  try {
    const v = window.localStorage.getItem(VOICE_GENDER_KEY);
    return v === "female" || v === "male" ? v : null;
  } catch {
    return null;
  }
}
export function writeGender(g: VoiceGender): void {
  try {
    window.localStorage.setItem(VOICE_GENDER_KEY, g);
  } catch {
    /* storage blocked: the choice then lasts this visit */
  }
}
export const CONVERSE_KEY = "yt_jarvis_converse";

export function readFlag(key: string, fallback: boolean): boolean {
  try {
    const v = window.localStorage.getItem(key);
    return v === null ? fallback : v === "1";
  } catch {
    return fallback;
  }
}

export function writeFlag(key: string, on: boolean): void {
  try {
    window.localStorage.setItem(key, on ? "1" : "0");
  } catch {
    /* blocked: the choice lasts until the page closes */
  }
}

/** True / false once chosen, null while the learner has not chosen yet. */
export function readChoice(key: string): boolean | null {
  try {
    const v = window.localStorage.getItem(key);
    return v === null ? null : v === "1";
  } catch {
    return null;
  }
}

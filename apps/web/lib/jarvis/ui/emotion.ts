/**
 * Brownie's face shows how it is: it listens when the mic is open, thinks while it works, talks while it speaks, and lights up with a
 * short mood after something happens (a lesson finished, a slip, a picture appearing). Pure: the screen gives it the facts.
 */
export type Emotion = "neutral" | "happy" | "listening" | "thinking" | "speaking" | "surprised" | "curious" | "sleepy" | "proud" | "oops";

/** The copy key for what Brownie is doing, shown in words next to the title. */
export function statusKey(e: Emotion): string {
  if (e === "listening") return "ui.status.listening";
  if (e === "thinking") return "ui.status.thinking";
  if (e === "speaking") return "ui.status.speaking";
  if (e === "sleepy") return "ui.status.sleepy";
  return "ui.status.ready";
}

/** A short mood the screen sets for a few seconds after something happens. */
export type Mood = "happy" | "surprised" | "curious" | "proud" | "oops";

export const MOOD_MS = 3600;
export const SLEEPY_AFTER_MS = 45_000;

export interface FaceFacts {
  listening: boolean;
  thinking: boolean;
  speaking: boolean;
  mood: Mood | null;
  /** Nothing has happened for a long while. */
  idle: boolean;
}

/** What the face should show. Busy states beat moods (a learner who is talking is listened to first); a mood beats resting. */
export function emotionFor(f: FaceFacts): Emotion {
  if (f.listening) return "listening";
  if (f.thinking) return "thinking";
  if (f.speaking) return "speaking";
  if (f.mood) return f.mood;
  if (f.idle) return "sleepy";
  return "neutral";
}

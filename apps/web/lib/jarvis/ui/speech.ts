/**
 * The browser's own voice, with the best installed voice chosen and text said the way people say it (see voice.ts).
 * Voice replies are on by themselves; the learner can say "turn off the voice" (browsers need a tap or a key first). Nothing is recorded or sent.
 * It also reports when it starts and finishes talking, which the stop control and "Talk mode" (mic reopens) use. Every
 * browser feature is guarded, so a browser without speech simply stays silent.
 */
import { applyLexicon } from "./lexicon";
import { pickVoice, sentences, speakable } from "./voice";

export class Speaker {
  private on = false;
  private active = false;
  private gen = 0; // a new line cancels the old one; only the newest utterance's events count
  private onSpeaking: ((speaking: boolean) => void) | null = null;
  private onIdle: (() => void) | null = null;

  constructor(
    private readonly synth: SpeechSynthesis | undefined,
    private readonly lang: string,
  ) {}

  get available(): boolean {
    return !!this.synth;
  }
  get enabled(): boolean {
    return this.on;
  }
  get speaking(): boolean {
    return this.active;
  }

  /** `onSpeaking` fires when talking starts or stops; `onIdle` only when a line ends naturally (not when it is cut off). */
  subscribe(handlers: { onSpeaking?: (speaking: boolean) => void; onIdle?: () => void }): void {
    this.onSpeaking = handlers.onSpeaking ?? null;
    this.onIdle = handlers.onIdle ?? null;
  }

  set(on: boolean): void {
    this.on = on;
    if (!on) this.stop();
  }

  say(text: string): void {
    if (!this.on || !this.synth || !text.trim() || typeof SpeechSynthesisUtterance === "undefined") return;
    const mine = ++this.gen;
    const parts = sentences(applyLexicon(speakable(text), this.lang));
    try {
      this.synth.cancel?.();
      this.setActive(true);
      const voice = this.bestVoice();
      const next = (i: number) => {
        if (mine !== this.gen) return; // a newer line (or Stop) took over
        const utterance = new SpeechSynthesisUtterance(parts[i]);
        utterance.lang = voice?.lang ?? this.lang;
        if (voice) utterance.voice = voice;
        utterance.rate = 0.97;
        utterance.pitch = 1;
        const last = i === parts.length - 1;
        utterance.onend = () => {
          if (mine !== this.gen) return;
          if (!last) return next(i + 1);
          this.setActive(false);
          this.onIdle?.();
        };
        utterance.onerror = () => {
          if (mine !== this.gen) return;
          this.setActive(false);
        };
        this.synth?.speak(utterance);
      };
      next(0);
    } catch {
      this.setActive(false);
    }
  }

  /** The best installed voice for the language. The list can arrive late, so it is read on every line. */
  private bestVoice(): SpeechSynthesisVoice | null {
    try {
      const voices = this.synth?.getVoices?.() ?? [];
      return voices.length ? pickVoice(voices, this.lang) : null;
    } catch {
      return null;
    }
  }

  stop(): void {
    this.gen++;
    try {
      this.synth?.cancel?.();
    } catch {
      /* nothing to stop */
    }
    this.setActive(false);
  }

  private setActive(next: boolean): void {
    if (this.active === next) return;
    this.active = next;
    this.onSpeaking?.(next);
  }
}

/**
 * The browser's own voice. Off until the learner turns voice replies on (browsers need a tap first). Nothing is recorded or sent.
 * It also reports when it starts and finishes talking, which the stop control and "Talk mode" (mic reopens) use. Every
 * browser feature is guarded, so a browser without speech simply stays silent.
 */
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
    try {
      this.synth.cancel?.();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = this.lang;
      const finish = (natural: boolean) => {
        if (mine !== this.gen) return;
        this.setActive(false);
        if (natural) this.onIdle?.();
      };
      utterance.onend = () => finish(true);
      utterance.onerror = () => finish(false);
      this.setActive(true);
      this.synth.speak(utterance);
    } catch {
      this.setActive(false);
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

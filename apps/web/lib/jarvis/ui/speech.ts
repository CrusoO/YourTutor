import { speak } from "@/lib/ui";

/** The browser's own voice. Off until the learner taps Voice (browsers need a tap first). Nothing is recorded or sent. */
export class Speaker {
  private on = false;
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
  set(on: boolean): void {
    this.on = on;
    if (!on) this.synth?.cancel?.();
  }
  say(text: string): void {
    if (this.on) speak(text, this.lang, this.synth);
  }
  stop(): void {
    this.synth?.cancel?.();
  }
}

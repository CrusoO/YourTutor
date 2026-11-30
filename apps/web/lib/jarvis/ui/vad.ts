/**
 * Knowing when someone has started and stopped talking, from loudness alone. Pure: it is fed one loudness number per short
 * slice of microphone audio and answers with what just happened. It learns the room's background level first, so a quiet room
 * and a noisy one both work, and it never needs a model.
 */
export type VadEvent = "none" | "start" | "end" | "timeout";

export interface VadOptions {
  /** Never treat anything quieter than this (RMS, 0 to 1) as speech, however quiet the room. */
  minLevel: number;
  /** Speech starts when the level passes the background level times this. */
  startFactor: number;
  /** Quiet for this long after speech means the sentence is finished. */
  endSilenceMs: number;
  /** Nothing heard for this long: give up. */
  noSpeechMs: number;
  /** A sentence longer than this is cut off and sent. */
  maxSpeechMs: number;
  /** How long to listen to the room before judging. */
  calibrateMs: number;
}

export const DEFAULT_VAD: VadOptions = { minLevel: 0.012, startFactor: 3, endSilenceMs: 1000, noSpeechMs: 8000, maxSpeechMs: 20000, calibrateMs: 250 };

export class Endpointer {
  private floor = 0;
  private floorMs = 0;
  private elapsed = 0;
  private speaking = false;
  private speechMs = 0;
  private quietMs = 0;
  private loudRun = 0;
  private done = false;

  constructor(private readonly o: VadOptions = DEFAULT_VAD) {}

  get inSpeech(): boolean {
    return this.speaking;
  }

  /** The level (RMS) of the next slice, and how long that slice lasted. */
  push(rms: number, ms: number): VadEvent {
    if (this.done) return "none";
    this.elapsed += ms;
    if (this.floorMs < this.o.calibrateMs) {
      // the first moments set the background level (and cannot start speech)
      this.floor = (this.floor * this.floorMs + rms * ms) / (this.floorMs + ms);
      this.floorMs += ms;
      return "none";
    }
    const loud = rms > Math.max(this.o.minLevel, this.floor * this.o.startFactor);
    if (!this.speaking) {
      this.loudRun = loud ? this.loudRun + 1 : 0;
      if (this.loudRun >= 2) {
        // two loud slices in a row: someone is talking, not a click
        this.speaking = true;
        this.speechMs = 0;
        this.quietMs = 0;
        return "start";
      }
      if (this.elapsed >= this.o.noSpeechMs) {
        this.done = true;
        return "timeout";
      }
      return "none";
    }
    this.speechMs += ms;
    this.quietMs = rms > Math.max(this.o.minLevel * 0.8, this.floor * this.o.startFactor * 0.75) ? 0 : this.quietMs + ms;
    if (this.quietMs >= this.o.endSilenceMs || this.speechMs >= this.o.maxSpeechMs) {
      this.done = true;
      return "end";
    }
    return "none";
  }
}

export function rms(frame: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
  return Math.sqrt(sum / Math.max(1, frame.length));
}

/**
 * Pre-recorded narration. The authored lines (the sentences of the explainer scenes, and a few fixed lines) are spoken once,
 * offline, with the natural voice, saved as small audio files and shipped with the app. A learner on any device hears the same
 * warm voice at once, with no model to download and nothing to compute. A line with no recording is spoken the usual way.
 *
 * Lines are found by a short hash of their exact text, so changing a sentence in a scene means recording it again
 * (`npm run narration`); a test fails until that is done.
 */

/** A fast, stable 53-bit hash of text (cyrb53), as 14 hex digits. Same function in the browser and in the recording script. */
export function lineKey(text: string): string {
  const s = text.replace(/\s+/g, " ").trim();
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const n = 4294967296 * (2097151 & h2) + (h1 >>> 0);
  return n.toString(16).padStart(14, "0");
}

export interface Manifest {
  version: 1;
  voice: string;
  model: string;
  lines: Record<string, { f: string; s: number }>;
}

export interface ClipRef {
  url: string;
  seconds: number;
}

/** Looks up recorded lines. The manifest is fetched once; until it arrives (or if it cannot be fetched) nothing is found. */
export class NarrationClips {
  private manifest: Manifest | null = null;
  private pending: Promise<void> | null = null;

  constructor(
    private readonly base = "/narration/en",
    private readonly fetcher: typeof fetch = (...a) => fetch(...a),
  ) {}

  load(): Promise<void> {
    this.pending ??= this.fetcher(`${this.base}/manifest.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((m: Manifest | null) => {
        if (m && m.version === 1 && m.lines) this.manifest = m;
      })
      .catch(() => undefined); // no recordings is fine: the voice speaks as before
    return this.pending;
  }

  lookup(text: string): ClipRef | null {
    const hit = this.manifest?.lines[lineKey(text)];
    return hit ? { url: `${this.base}/${hit.f}`, seconds: hit.s } : null;
  }

  get size(): number {
    return this.manifest ? Object.keys(this.manifest.lines).length : 0;
  }
}

export type ClipResult = "ended" | "failed" | "stopped";

/** Plays one recording. Replaceable so tests need no audio hardware. */
export interface ClipPlayer {
  play(url: string): Promise<ClipResult>;
  stop(): void;
  /** How fast recordings play, 1 for normal. Optional: a test player can ignore it. */
  setRate?(rate: number): void;
}

/** The real player: a plain audio element, which every browser (and every phone) can play. */
import { vlog } from "./voice-debug";

export class AudioElementPlayer implements ClipPlayer {
  private audio: HTMLAudioElement | null = null;
  private finish: ((r: ClipResult) => void) | null = null;
  private rate = 1;

  setRate(rate: number): void {
    this.rate = rate;
  }

  play(url: string): Promise<ClipResult> {
    return new Promise((resolve) => {
      try {
        const a = new Audio(url);
        a.playbackRate = this.rate;
        (a as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true; // slower, not deeper
        this.audio = a;
        this.finish = resolve;
        a.onloadedmetadata = () => vlog("audio-loaded", `${a.duration.toFixed(1)}s muted=${a.muted} volume=${a.volume}`);
        a.onended = () => {
          vlog("audio-ended");
          this.done(a, "ended");
        };
        a.onerror = () => {
          vlog("audio-error", `code=${a.error?.code ?? "?"}`);
          this.done(a, "failed");
        };
        void a.play().then(
          () => vlog("audio-play-ok"),
          (e: unknown) => {
            vlog("audio-play-rejected", e instanceof Error ? e.name : String(e)); // NotAllowedError means the browser wants a tap first
            this.done(a, "failed");
          },
        ); // blocked or missing: the caller speaks the line instead
      } catch {
        resolve("failed");
      }
    });
  }

  private done(a: HTMLAudioElement, r: ClipResult): void {
    if (this.audio !== a) return;
    const f = this.finish;
    this.audio = null;
    this.finish = null;
    f?.(r);
  }

  stop(): void {
    const a = this.audio;
    const f = this.finish;
    this.audio = null;
    this.finish = null;
    try {
      a?.pause();
    } catch {
      /* already stopped */
    }
    f?.("stopped");
  }
}

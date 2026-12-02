/**
 * Speaking to Brownie with the browser's own speech recognition. The browser may send the audio to its maker, which is why the
 * screen asks once first. Only the transcript comes back here; it fills the message box and is read on the device.
 */
import { pickBestAlternative, speechLang } from "./speech-pick";

type RecEvent = { resultIndex?: number; results: ArrayLike<ArrayLike<{ transcript: string; confidence?: number }> & { isFinal?: boolean }> };
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous?: boolean;
  maxAlternatives?: number;
  onresult: ((e: RecEvent) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort?(): void;
};

/** What the screen needs from a listener: the browser's speech recognition, or listening on the device. */
export interface MicEngine {
  readonly active: boolean;
  start(h: ListenHandlers): boolean;
  stop(): void;
  abort(): void;
}

export type ListenError = "denied" | "silent" | "network" | "other";

export interface ListenHandlers {
  /** Words heard so far, before the browser is sure. */
  onInterim(text: string): void;
  /** The browser's final text for what was said. */
  onFinal(text: string): void;
  onError(kind: ListenError): void;
  /** Always the last call: the microphone is closed. */
  onEnd(): void;
}

function ctor(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Browsers that have the speech-recognition API but cannot ever reach a speech service. Embedded browsers (Electron: the VS Code
 * and Claude preview panes, desktop wrappers) ship no speech service, and Brave blocks the one Chrome uses. Showing a mic there only
 * leads to "denied" and "network" errors, so the mic is not offered; typing still works. Use Chrome or Edge for voice.
 */
export function listenBlockedHere(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/Electron\/|\bCode\/|Claude\//.test(ua)) return true;
  return !!(navigator as unknown as { brave?: unknown }).brave;
}

/** What the microphone depends on in this browser, for the test page. Reads only the browser; sends nothing. */
export function listenReport(): { api: boolean; blocked: boolean; secure: boolean; agent: string } {
  const w = typeof window === "undefined" ? undefined : window;
  return { api: !!ctor(), blocked: listenBlockedHere(), secure: !!w?.isSecureContext, agent: typeof navigator === "undefined" ? "" : navigator.userAgent };
}

export function listenSupported(): boolean {
  return !!ctor() && !listenBlockedHere();
}

function errorKind(code: string | undefined): ListenError | null {
  if (code === "aborted") return null; // we stopped it ourselves
  if (code === "not-allowed" || code === "service-not-allowed") return "denied";
  if (code === "no-speech") return "silent";
  if (code === "network") return "network";
  return "other";
}

const EMPTY: ReadonlySet<string> = new Set();

export class Listener {
  private rec: Recognition | null = null;
  private finished = false;

  /** `hints` are the words on screen that are worth listening for (see speech-pick.ts); read again for every phrase. */
  constructor(
    private readonly lang: string,
    private readonly hints: () => ReadonlySet<string> = () => EMPTY,
  ) {}

  get active(): boolean {
    return !!this.rec && !this.finished;
  }

  start(h: ListenHandlers): boolean {
    const R = ctor();
    if (!R) return false;
    let heard = false;
    let failed = false;
    const done = () => {
      if (this.finished) return;
      this.finished = true;
      if (!heard && !failed) h.onError("silent"); // closed without a word
      h.onEnd();
    };
    try {
      const r = new R();
      r.lang = speechLang(this.lang); // "en" becomes "en-IN": a bare "en" is read as US English and mishears Indian accents
      r.interimResults = true;
      r.continuous = true; // keeps listening across pauses; the screen reopens it whenever the browser closes it
      r.maxAlternatives = 5; // several guesses for each phrase, so the best one for this page can be chosen
      r.onresult = (e) => {
        let interim = "";
        let final = "";
        const from = e.resultIndex ?? 0;
        for (let i = from; i < e.results.length; i++) {
          const res = e.results[i];
          const alts = Array.from({ length: res.length }, (_, k) => ({ text: res[k]?.transcript ?? "", confidence: res[k]?.confidence ?? (k === 0 ? 0.9 : 0.5) }));
          const t = res.isFinal === false ? (alts[0]?.text ?? "") : pickBestAlternative(alts, this.hints());
          // a result without the flag is taken as final (older engines)
          if (res.isFinal === false) interim += `${t} `;
          else final += `${t} `;
        }
        if (final.trim()) {
          heard = true;
          h.onFinal(final.trim());
        } else if (interim.trim()) {
          heard = true;
          h.onInterim(interim.trim());
        }
      };
      r.onerror = (e) => {
        const kind = errorKind(e?.error);
        if (kind && !failed) {
          failed = true;
          h.onError(kind);
        }
      };
      r.onend = done;
      this.rec = r;
      r.start();
      return true;
    } catch {
      this.finished = true;
      h.onError("other");
      h.onEnd();
      return false;
    }
  }

  /** Stop and keep whatever was heard. */
  stop(): void {
    try {
      this.rec?.stop();
    } catch {
      /* already closed */
    }
  }

  /** Stop without waiting for a result and without telling the screen. */
  abort(): void {
    this.finished = true;
    try {
      (this.rec?.abort ?? this.rec?.stop)?.call(this.rec);
    } catch {
      /* already closed */
    }
    this.rec = null;
  }
}

import { Endpointer, rms } from "./vad";
import type { ListenError, ListenHandlers } from "./listen";

/**
 * Listening on the device itself, for when the browser's own speech service is missing or cannot be reached (it often cannot:
 * it needs a server owned by the browser's maker). The microphone is read here, loudness decides when a sentence is over, and a
 * small Whisper model running in a worker turns it into text. The voice never leaves the device.
 */
export const DOWNLOAD_MB_ASR = 40;
export const ASR_MODEL_EN = "onnx-community/whisper-tiny.en";
export const ASR_MODEL_MULTI = "onnx-community/whisper-tiny";
const LANGUAGE_NAMES: Record<string, string> = { hi: "hindi", ne: "nepali", bn: "bengali", ta: "tamil", te: "telugu", mr: "marathi", gu: "gujarati", kn: "kannada", ml: "malayalam", pa: "punjabi", ur: "urdu" };

export interface AsrEngine {
  transcribe(samples: Float32Array, language: string): Promise<string>;
}

export type AsrState = "idle" | "loading" | "ready" | "failed";

/** Which model serves a language: the English-only one is smaller and more accurate for English. */
export function asrModelFor(locale: string): string {
  return locale.toLowerCase().split("-")[0] === "en" ? ASR_MODEL_EN : ASR_MODEL_MULTI;
}

export async function loadWhisper(model: string, onProgress: (percent: number) => void): Promise<AsrEngine> {
  const worker = new Worker(new URL("./local-asr.worker.ts", import.meta.url), { type: "module" });
  const waiting = new Map<number, { resolve: (t: string) => void; reject: (e: Error) => void }>();
  let nextId = 0;
  await new Promise<void>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data as { t: string; percent?: number; message?: string };
      if (m.t === "progress" && typeof m.percent === "number") onProgress(m.percent);
      else if (m.t === "ready") resolve();
      else if (m.t === "error") reject(new Error(m.message ?? "load failed"));
    };
    worker.onerror = (e) => reject(new Error(e.message || "worker failed"));
    worker.postMessage({ t: "load", model });
  }).catch((err) => {
    worker.terminate();
    throw err;
  });
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data as { t: string; id?: number; text?: string; message?: string };
    const w = m.id === undefined ? undefined : waiting.get(m.id);
    if (!w || m.id === undefined) return;
    waiting.delete(m.id);
    if (m.t === "text") w.resolve(m.text ?? "");
    else w.reject(new Error(m.message ?? "no text"));
  };
  worker.onerror = () => {
    for (const w of waiting.values()) w.reject(new Error("worker failed"));
    waiting.clear();
  };
  return {
    transcribe: (samples, language) =>
      new Promise<string>((resolve, reject) => {
        const id = ++nextId;
        waiting.set(id, { resolve, reject });
        worker.postMessage({ t: "say", id, samples, language: LANGUAGE_NAMES[language.toLowerCase().split("-")[0]] }, [samples.buffer]);
      }),
  };
}

/** Holds the on-device listener's state. `load` is injectable so tests never download a model. */
export class LocalAsr {
  private engine: AsrEngine | null = null;
  private pending: Promise<boolean> | null = null;
  state: AsrState = "idle";
  percent = 0;
  private listener: ((state: AsrState, percent: number) => void) | null = null;

  constructor(
    private readonly model: string = ASR_MODEL_EN,
    private readonly load: (model: string, onProgress: (p: number) => void) => Promise<AsrEngine> = loadWhisper,
  ) {}

  get ready(): boolean {
    return this.state === "ready" && !!this.engine;
  }

  subscribe(fn: ((state: AsrState, percent: number) => void) | null): void {
    this.listener = fn;
  }

  private set(state: AsrState, percent = this.percent) {
    this.state = state;
    this.percent = percent;
    this.listener?.(state, percent);
  }

  start(): Promise<boolean> {
    if (this.ready) return Promise.resolve(true);
    if (this.pending) return this.pending;
    this.set("loading", 0);
    this.pending = this.load(this.model, (p) => this.set("loading", p))
      .then((engine) => {
        this.engine = engine;
        this.set("ready", 100);
        return true;
      })
      .catch(() => {
        this.engine = null;
        this.pending = null; // a later try may work
        this.set("failed", 0);
        return false;
      });
    return this.pending;
  }

  transcribe(samples: Float32Array, language: string): Promise<string> {
    if (!this.engine) return Promise.reject(new Error("on-device listening not ready"));
    return this.engine.transcribe(samples, language);
  }
}

/** Can this device run on-device listening at all? (A worker, WebAssembly and a microphone API.) The model download is a separate choice. */
/**
 * The small model on the device is only fit for English. The multilingual tiny model gets Hindi badly wrong (published tests put
 * its word error rate on Hindi above 100%), so Hindi and Nepali are never sent to it: they need the browser's own listening service.
 */
export function localAsrSupports(lang: string): boolean {
  return lang.toLowerCase().split("-")[0] === "en";
}

export function localAsrCapable(): boolean {
  try {
    return typeof window !== "undefined" && typeof WebAssembly !== "undefined" && typeof Worker !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
  } catch {
    return false;
  }
}

/** Where microphone audio comes from. Replaceable so tests need no microphone. */
export interface Capture {
  /** Starts reading. `onFrame` gets slices of mono audio at `rate` Hz. Resolves with a function that stops it. Rejects when the microphone is refused. */
  open(onFrame: (samples: Float32Array, rate: number) => void): Promise<() => void>;
}

export const micCapture: Capture = {
  async open(onFrame) {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      stream.getTracks().forEach((t) => t.stop());
      throw new Error("no audio");
    }
    let ctx: AudioContext;
    try {
      ctx = new Ctor({ sampleRate: 16000 });
    } catch {
      ctx = new Ctor();
    }
    const source = ctx.createMediaStreamSource(stream);
    const node = ctx.createScriptProcessor(2048, 1, 1);
    node.onaudioprocess = (e) => onFrame(new Float32Array(e.inputBuffer.getChannelData(0)), ctx.sampleRate);
    source.connect(node);
    node.connect(ctx.destination); // a script processor only runs while connected; it outputs silence
    return () => {
      try {
        node.disconnect();
        source.disconnect();
      } catch {
        /* already closed */
      }
      stream.getTracks().forEach((t) => t.stop());
      void ctx.close().catch(() => undefined);
    };
  },
};

/** Linear resampling to 16 kHz, which the model expects. Cheap, and good enough for speech. */
export function to16k(samples: Float32Array, rate: number): Float32Array {
  if (rate === 16000) return samples;
  const ratio = rate / 16000;
  const out = new Float32Array(Math.floor(samples.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const at = i * ratio;
    const a = Math.floor(at);
    const b = Math.min(samples.length - 1, a + 1);
    out[i] = samples[a] + (samples[b] - samples[a]) * (at - a);
  }
  return out;
}

/** Same shape as the browser listener, so the screen can use either. */
export class LocalListener {
  private close: (() => void) | null = null;
  private finished = false;
  private started = false;
  private flush: (() => void) | null = null; // sends what was heard so far

  constructor(
    private readonly asr: LocalAsr,
    private readonly lang: string,
    private readonly capture: Capture = micCapture,
  ) {}

  get active(): boolean {
    return this.started && !this.finished;
  }

  start(h: ListenHandlers): boolean {
    this.started = true;
    const vad = new Endpointer();
    const chunks: Float32Array[] = [];
    const preRoll: Float32Array[] = []; // a little before the first loud slice, so the start of the word is not lost
    let rate = 16000;
    let ended = false;

    const finish = (error?: ListenError) => {
      if (this.finished) return;
      this.finished = true;
      this.close?.();
      this.close = null;
      if (error) h.onError(error);
      h.onEnd();
    };

    const transcribe = async () => {
      const total = chunks.reduce((n, c) => n + c.length, 0);
      if (!total) return finish("silent");
      const all = new Float32Array(total);
      let at = 0;
      for (const c of chunks) {
        all.set(c, at);
        at += c.length;
      }
      try {
        const text = (await this.asr.transcribe(to16k(all, rate), this.lang)).replace(/\[[^\]]*\]|\([^)]*\)/g, " ").replace(/\s+/g, " ").trim(); // sound notes like [BLANK_AUDIO] are not words
        if (this.finished) return;
        if (!text) return finish("silent");
        h.onFinal(text);
        finish();
      } catch {
        finish("other");
      }
    };

    this.flush = () => {
      if (ended || this.finished) return;
      ended = true;
      this.close?.(); // stop the microphone at once; transcribing takes a moment
      this.close = null;
      void transcribe();
    };

    this.capture
      .open((samples, r) => {
        if (this.finished || ended) return;
        rate = r;
        const ms = (samples.length / r) * 1000;
        const event = vad.push(rms(samples), ms);
        if (event === "start") chunks.push(...preRoll.splice(0));
        if (vad.inSpeech) chunks.push(samples);
        else {
          preRoll.push(samples);
          if (preRoll.length > 3) preRoll.shift();
        }
        if (event === "end") this.flush?.();
        else if (event === "timeout") finish("silent");
      })
      .then((close) => {
        if (this.finished) return close();
        this.close = close;
      })
      .catch(() => finish("denied"));
    return true;
  }

  /** Stop listening and use what was heard so far (nothing heard: "silent"). */
  stop(): void {
    if (this.finished) return;
    this.flush?.();
  }

  abort(): void {
    this.finished = true;
    this.close?.();
    this.close = null;
  }
}

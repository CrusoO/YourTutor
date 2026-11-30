/**
 * A natural-sounding voice that runs ON THE DEVICE (Kokoro-82M, Apache-2.0, through the kokoro-js package). After a one-time
 * download of the model (cached by the browser) it needs no internet, sends nothing anywhere, and sounds the same on every
 * device. It is English only for now. The package is loaded only when the learner agrees to the download, so it adds nothing
 * to the page until then.
 */
export interface Clip {
  samples: Float32Array;
  rate: number;
}

export interface NeuralEngine {
  generate(text: string): Promise<Clip>;
}

export type NeuralState = "idle" | "loading" | "ready" | "slow" | "failed";

/** Slower than this (generation time divided by speech length) and the natural voice would stall mid-sentence, so it is not used. */
export const MAX_REAL_TIME_FACTOR = 0.9;

export const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";
export const VOICE_ID = "af_heart"; // a warm American English voice, graded A by its authors
/** Roughly what the one-time download weighs, shown to the learner before they agree (megabytes). */
export const DOWNLOAD_MB = 90;

/**
 * Loads the real engine inside a Web Worker (see neural.worker.ts), so making speech never freezes the page. Nothing is fetched
 * until this runs.
 */
export async function loadKokoro(onProgress: (percent: number) => void): Promise<NeuralEngine> {
  const worker = new Worker(new URL("./neural.worker.ts", import.meta.url), { type: "module" });
  type Waiter = { resolve: (c: Clip) => void; reject: (e: Error) => void };
  const waiting = new Map<number, Waiter>();
  let nextId = 0;
  await new Promise<void>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent) => {
      const m = e.data as { t: string; percent?: number; message?: string };
      if (m.t === "progress" && typeof m.percent === "number") onProgress(m.percent);
      else if (m.t === "ready") resolve();
      else if (m.t === "error") reject(new Error(m.message ?? "load failed"));
    };
    worker.onerror = (e) => reject(new Error(e.message || "worker failed"));
    worker.postMessage({ t: "load" });
  }).catch((err) => {
    worker.terminate();
    throw err;
  });
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data as { t: string; id?: number; samples?: Float32Array; rate?: number; message?: string };
    const w = m.id === undefined ? undefined : waiting.get(m.id);
    if (!w || m.id === undefined) return;
    waiting.delete(m.id);
    if (m.t === "clip" && m.samples && m.rate) w.resolve({ samples: m.samples, rate: m.rate });
    else w.reject(new Error(m.message ?? "no audio"));
  };
  worker.onerror = () => {
    for (const w of waiting.values()) w.reject(new Error("worker failed"));
    waiting.clear();
  };
  return {
    generate: (text: string) =>
      new Promise<Clip>((resolve, reject) => {
        const id = ++nextId;
        waiting.set(id, { resolve, reject });
        worker.postMessage({ t: "say", id, text });
      }),
  };
}

/** Holds the voice's state. `load` is injectable so tests never download a model. */
export class NeuralVoice {
  private engine: NeuralEngine | null = null;
  private pending: Promise<boolean> | null = null;
  state: NeuralState = "idle";
  percent = 0;
  /** Generation time over speech length, measured once after loading (0 until measured). */
  factor = 0;
  private listener: ((state: NeuralState, percent: number) => void) | null = null;

  constructor(private readonly load: (onProgress: (percent: number) => void) => Promise<NeuralEngine> = loadKokoro) {}

  get ready(): boolean {
    return this.state === "ready" && !!this.engine;
  }

  subscribe(fn: ((state: NeuralState, percent: number) => void) | null): void {
    this.listener = fn;
  }

  private set(state: NeuralState, percent = this.percent) {
    this.state = state;
    this.percent = percent;
    this.listener?.(state, percent);
  }

  /** Starts (or joins) the load. Resolves true when the voice is ready, false when it could not be loaded. */
  start(): Promise<boolean> {
    if (this.ready) return Promise.resolve(true);
    if (this.pending) return this.pending;
    this.set("loading", 0);
    this.pending = this.load((p) => this.set("loading", p))
      .then(async (engine) => {
        this.engine = engine;
        // Is this device fast enough to speak live? The first run warms the engine up; the second is measured.
        try {
          await engine.generate("Hello there.");
          const t0 = performance.now();
          const clip = await engine.generate("I am Brownie, and I am here to help you learn.");
          const seconds = clip.samples.length / clip.rate;
          this.factor = seconds >= 0.5 ? (performance.now() - t0) / 1000 / seconds : 0; // a clip too short to measure counts as fast
        } catch {
          this.factor = 0;
        }
        if (this.factor > MAX_REAL_TIME_FACTOR) {
          this.engine = null;
          this.set("slow", 100);
          return false;
        }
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

  generate(text: string): Promise<Clip> {
    if (!this.engine) return Promise.reject(new Error("neural voice not ready"));
    return this.engine.generate(text);
  }
}

/**
 * Is this device likely to run the natural voice fast enough? A cheap check before offering a ~90 MB download: WebAssembly with
 * threads (the page must be cross-origin isolated), at least 6 logical cores, enough memory when the browser says, no data saver,
 * and a desktop-style pointer (phones are left on the browser voice for now). The speed check after loading has the last word.
 */
export function neuralCapable(): boolean {
  try {
    if (typeof window === "undefined" || typeof WebAssembly === "undefined" || typeof Worker === "undefined") return false;
    if (!window.crossOriginIsolated) return false;
    if ((navigator.hardwareConcurrency ?? 0) < 6) return false;
    const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
    if (typeof mem === "number" && mem < 4) return false;
    const saver = (navigator as unknown as { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saver) return false;
    return !window.matchMedia?.("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}

/** Plays a clip. Replaceable so tests need no audio hardware. */
export interface Player {
  play(clip: Clip): Promise<void>;
  stop(): void;
}

/** The real player: the Web Audio API. The context is made on first use, which happens inside a tap or a key press. */
export class WebAudioPlayer implements Player {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private done: (() => void) | null = null;

  play(clip: Clip): Promise<void> {
    return new Promise((resolve) => {
      try {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return resolve();
        this.ctx ??= new Ctor();
        const ctx = this.ctx;
        void ctx.resume?.();
        const buffer = ctx.createBuffer(1, clip.samples.length, clip.rate);
        buffer.copyToChannel(clip.samples as Float32Array<ArrayBuffer>, 0);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        this.source = src;
        this.done = resolve;
        src.onended = () => {
          if (this.source === src) this.source = null;
          this.done = null;
          resolve();
        };
        src.start();
      } catch {
        resolve();
      }
    });
  }

  stop(): void {
    const src = this.source;
    const done = this.done;
    this.source = null;
    this.done = null;
    try {
      src?.stop();
    } catch {
      /* already finished */
    }
    done?.();
  }
}

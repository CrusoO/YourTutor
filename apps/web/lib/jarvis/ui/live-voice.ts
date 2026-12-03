/**
 * A natural voice for lines nobody could record in advance (Brownie's answer to what was just asked), made by a speech service one
 * sentence at a time and kept, so a sentence is paid for once. Everything here is plain code with the service injected, so tests use a
 * fake and no key or network is needed. Off unless a build gives it an address (see JarvisApp).
 *
 * What it will and will not do:
 *  - Only Brownie's own sentence is ever sent, never what the learner typed. It is cleaned first: addresses, phone numbers and links are
 *    removed, so a reply that echoes one does not carry it out of the device.
 *  - A character budget per month is kept on the device and stops further requests when it is used up. That is a guard for one device,
 *    not the real limit: the server in front of the service must enforce the budget that matters.
 *  - Failure is silent, not robotic: no browser voice takes over.
 */
import { vlog } from "./voice-debug";

const REQUEST_TIMEOUT_MS = 20_000;

export type FetchAudio = (text: string, lang: string, voice: "female" | "male") => Promise<Blob>;

export interface BudgetStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

/** Remove what must not leave the device inside a spoken sentence. */
export function scrubForVoice(text: string): string {
  return text
    .replace(/https?:\/\/\S+|www\.\S+/gi, " ")
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, " ")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** A short stable key for a sentence in a language (FNV-1a). Not for security, only for the cache. */
export function sentenceKey(lang: string, text: string): string {
  let h = 0x811c9dc5;
  const s = `${lang}|${text}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

const month = (now: Date) => `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;

export class LiveVoice {
  private readonly cache = new Map<string, string>(); // sentence key -> object URL of its audio
  private readonly inflight = new Map<string, Promise<string | null>>();
  private voice: "female" | "male" = "male"; // what the service used before there was a choice

  /** The voice the learner chose. Each voice has its own saved sentences, so changing it never plays the other one. */
  setVoice(v: "female" | "male"): void {
    this.voice = v;
  }

  constructor(
    private readonly fetchAudio: FetchAudio,
    private readonly opts: {
      monthlyChars: number;
      store: BudgetStore;
      now?: () => Date;
      makeUrl?: (blob: Blob) => string;
    },
  ) {}

  get ready(): boolean {
    return this.opts.monthlyChars > 0 && this.used() < this.opts.monthlyChars;
  }

  private budgetKey(): string {
    return `jarvis.livevoice.${month((this.opts.now ?? (() => new Date()))())}`;
  }

  /** Characters sent this month from this device. */
  used(): number {
    const n = Number(this.opts.store.get(this.budgetKey()));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  /** The audio address for one sentence, or null when it must stay silent (empty, over budget, or the service failed). */
  url(sentence: string, lang: string): Promise<string | null> {
    const text = scrubForVoice(sentence);
    if (!text) return Promise.resolve(null);
    const voice = this.voice;
    const key = sentenceKey(`${lang}|${voice}`, text);
    const hit = this.cache.get(key);
    if (hit) return Promise.resolve(hit); // already paid for
    const going = this.inflight.get(key);
    if (going) return going;
    if (this.used() + text.length > this.opts.monthlyChars) return Promise.resolve(null);
    // count before the request, so a burst of calls cannot overshoot the budget
    this.opts.store.set(this.budgetKey(), String(this.used() + text.length));
    const job = this.fetchAudio(text, lang, voice)
      .then((blob) => {
        const url = (this.opts.makeUrl ?? ((b: Blob) => URL.createObjectURL(b)))(blob);
        this.cache.set(key, url);
        return url;
      })
      .catch((e: unknown) => {
        vlog("voice-fetch-failed", e instanceof Error ? e.message : String(e));
        return null;
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, job);
    return job;
  }
}

/** The real fetcher: posts the sentence to the API's /voice/speak and gets audio back. The key stays on the server. */
export function httpFetchAudio(send: (path: string, init: RequestInit) => Promise<Response>): FetchAudio {
  return async (text, lang, voice) => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), REQUEST_TIMEOUT_MS); // a hung request must not hold up every line after it
    try {
      const res = await send("/voice/speak", {
        signal: abort.signal,
        method: "POST",
        headers: { "content-type": "application/json" }, // the API reads the body as JSON only with this
        body: JSON.stringify({ text, lang, voice }),
      });
      if (!res.ok || res.status === 204) {
        vlog("voice-http", `${res.status} reason=${res.headers.get("x-voice-reason") ?? "-"}`);
        throw new Error(`voice ${res.status}`); // 204: the server chose silence (budget, language, off)
      }
      return await res.blob();
    } finally {
      clearTimeout(timer);
    }
  };
}

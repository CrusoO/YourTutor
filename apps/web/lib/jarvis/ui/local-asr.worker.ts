/**
 * Speech-to-text on the device, in a Web Worker so the page never freezes. A small Whisper model (Apache-2.0 / MIT) is
 * downloaded once and cached by the browser; after that it needs no internet and the voice never leaves the device.
 * The page sends { t: "load", model } once, then { t: "say", id, samples (16 kHz mono), language } for each sentence.
 */
import { pipeline } from "@huggingface/transformers";

type Scope = {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  onmessage: ((e: { data: { t: string; id?: number; model?: string; samples?: Float32Array; language?: string } }) => void) | null;
};
const ctx = self as unknown as Scope;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let asr: any = null;
let multilingual = false;
const files = new Map<string, { loaded: number; total: number }>();

ctx.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.t === "load" && m.model) {
      multilingual = !m.model.endsWith(".en");
      asr = await pipeline("automatic-speech-recognition", m.model, {
        dtype: "q8",
        device: "wasm",
        progress_callback: (p: { status?: string; file?: string; loaded?: number; total?: number }) => {
          if (p.status !== "progress" || !p.file || !p.total) return;
          files.set(p.file, { loaded: p.loaded ?? 0, total: p.total });
          let loaded = 0;
          let total = 0;
          for (const f of files.values()) {
            loaded += f.loaded;
            total += f.total;
          }
          if (total) ctx.postMessage({ t: "progress", percent: Math.min(99, Math.round((loaded / total) * 100)) });
        },
      });
      ctx.postMessage({ t: "ready" });
    } else if (m.t === "say" && asr && m.samples) {
      const out = await asr(m.samples, multilingual && m.language ? { language: m.language, task: "transcribe" } : {});
      const text = String(Array.isArray(out) ? out[0]?.text ?? "" : out?.text ?? "").trim();
      ctx.postMessage({ t: "text", id: m.id, text });
    }
  } catch (err) {
    ctx.postMessage({ t: "error", id: m.id, message: String(err instanceof Error ? err.message : err) });
  }
};

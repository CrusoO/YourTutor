/**
 * The natural voice's engine, run in a Web Worker so that making speech never freezes the page. The page sends
 * { t: "load" } once, then { t: "say", id, text } for each sentence, and gets progress, ready, and clip messages back.
 * Typed as a plain worker scope so it does not clash with the page's DOM types.
 */
import { KokoroTTS } from "kokoro-js";

const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";
const VOICE_ID = "af_heart";

type Scope = {
  postMessage(message: unknown, transfer?: Transferable[]): void;
  onmessage: ((e: { data: { t: string; id?: number; text?: string } }) => void) | null;
};
const ctx = self as unknown as Scope;

let tts: KokoroTTS | null = null;
const files = new Map<string, { loaded: number; total: number }>();

ctx.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.t === "load") {
      tts = await KokoroTTS.from_pretrained(MODEL_ID, {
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
    } else if (m.t === "say" && tts && typeof m.text === "string") {
      const out = await tts.generate(m.text, { voice: VOICE_ID, speed: 1 });
      const samples = out.audio;
      ctx.postMessage({ t: "clip", id: m.id, samples, rate: out.sampling_rate }, [samples.buffer]);
    }
  } catch (err) {
    ctx.postMessage({ t: "error", id: m.id, message: String(err instanceof Error ? err.message : err) });
  }
};

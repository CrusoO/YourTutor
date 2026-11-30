/**
 * Records the authored lines with the natural voice, once, offline, and saves them as small MP3 files in public/narration/en.
 * Run it again after changing the words of a scene (a test fails until the recordings match the text):
 *
 *   FFMPEG=/path/to/ffmpeg npm run narration            # records only what is missing
 *   FFMPEG=/path/to/ffmpeg npm run narration -- --force # records everything again
 *
 * Needs the model (Kokoro-82M, Apache-2.0), downloaded once from the Hugging Face hub, and an ffmpeg with MP3 support (on the
 * PATH, or named in FFMPEG). Nothing here runs in production: the recordings are plain files that ship with the app.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { KokoroTTS } from "kokoro-js";
import { authoredLines } from "../lib/jarvis/scene/lines";
import { applyLexicon } from "../lib/jarvis/ui/lexicon";
import { lineKey, type Manifest } from "../lib/jarvis/ui/narration";
import { sentences, speakable } from "../lib/jarvis/ui/voice";

const OUT = process.env.NARRATION_OUT || join(process.cwd(), "public", "narration", "en"); // NARRATION_OUT: record somewhere else first, then copy over
const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
const VOICE = "af_heart";
const DTYPE = (process.env.KOKORO_DTYPE as "fp32" | "q8" | undefined) ?? "fp32"; // offline, so quality comes first
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const FORCE = process.argv.includes("--force");
const GAP_SECONDS = 0.18; // a breath between sentences

function encodeMp3(samples: Float32Array, rate: number, file: string): void {
  const bytes = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength);
  const r = spawnSync(FFMPEG, ["-y", "-loglevel", "error", "-f", "f32le", "-ar", String(rate), "-ac", "1", "-i", "pipe:0", "-af", "silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=-1:stop_duration=0.3:stop_threshold=-45dB:stop_silence=0.22,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-18:TP=-2:LRA=7", "-ar", "24000", "-b:a", "56k", file], { input: bytes });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${r.stderr?.toString() ?? r.error?.message}`);
}

/** The length of the finished file (silence was trimmed), from ffmpeg; falls back to the length before trimming. */
function probeSeconds(file: string, fallback: number): number {
  const r = spawnSync(FFMPEG, ["-hide_banner", "-i", file, "-f", "null", "-"], { encoding: "utf8" });
  const m = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/g;
  let last: RegExpExecArray | null = null;
  let x: RegExpExecArray | null;
  while ((x = m.exec(r.stderr ?? ""))) last = x;
  return last ? Math.round((Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3])) * 100) / 100 : Math.round(fallback * 100) / 100;
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const manifestPath = join(OUT, "manifest.json");
  const manifest: Manifest = existsSync(manifestPath) && !FORCE ? JSON.parse(readFileSync(manifestPath, "utf8")) : { version: 1, voice: VOICE, model: "Kokoro-82M (Apache-2.0)", lines: {} };
  const lines = authoredLines();
  const todo = lines.filter((l) => FORCE || !manifest.lines[lineKey(l)] || !existsSync(join(OUT, manifest.lines[lineKey(l)].f)));
  console.log(`${lines.length} authored lines, ${todo.length} to record (${DTYPE}, voice ${VOICE}).`);
  if (!todo.length) return;
  const tts = await KokoroTTS.from_pretrained(MODEL, { dtype: DTYPE, device: "cpu" });
  let done = 0;
  for (const text of todo) {
    const parts = sentences(applyLexicon(speakable(text), "en"));
    const clips: Float32Array[] = [];
    let rate = 24000;
    for (const part of parts) {
      const out = await tts.generate(part, { voice: VOICE, speed: 1 });
      clips.push(out.audio);
      rate = out.sampling_rate;
    }
    const gap = new Float32Array(Math.round(GAP_SECONDS * rate));
    const total = clips.reduce((n, c) => n + c.length, 0) + gap.length * (clips.length - 1);
    const all = new Float32Array(total);
    let at = 0;
    clips.forEach((c, i) => {
      all.set(c, at);
      at += c.length;
      if (i < clips.length - 1) at += gap.length;
    });
    const key = lineKey(text);
    const file = `${key}.mp3`;
    encodeMp3(all, rate, join(OUT, file));
    manifest.lines[key] = { f: file, s: probeSeconds(join(OUT, file), total / rate) };
    done += 1;
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 1)); // saved as it goes, so an interrupted run resumes
    console.log(`[${done}/${todo.length}] ${manifest.lines[key].s}s  ${text.slice(0, 70)}`);
  }
  // forget recordings of lines that no longer exist, so old words never linger
  const live = new Set(lines.map(lineKey));
  for (const k of Object.keys(manifest.lines)) if (!live.has(k)) delete manifest.lines[k];
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 1));
  console.log("Done.");
}

void main();

"use client";

import { useEffect, useMemo, useState } from "react";
import { currentLocale } from "@/lib/locale";
import { applyLexicon } from "@/lib/jarvis/ui/lexicon";
import { Listener, listenReport, type ListenError } from "@/lib/jarvis/ui/listen";
import { DOWNLOAD_MB, NeuralVoice, WebAudioPlayer, type NeuralState } from "@/lib/jarvis/ui/neural";
import { pickVoice, sentences, speakable, voiceScore } from "@/lib/jarvis/ui/voice";

const SAMPLE = "Water is H2O. A candle is 30 cm from the mirror, so 1/v = 1/f - 1/u. Where do you think the image will form?";

/**
 * A page to hear the voices installed in this browser. It shows which one Brownie picks and why, and says what Brownie would say
 * (symbols and units spoken the way people say them). Nothing is recorded or sent; it only uses the browser's own voice.
 */
export default function VoiceTest() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [text, setText] = useState(SAMPLE);
  const [rate, setRate] = useState(0.97);
  const [supported, setSupported] = useState(true);
  const lang = typeof window === "undefined" ? "en" : currentLocale();
  const neural = useMemo(() => new NeuralVoice(), []);
  const [nState, setNState] = useState<NeuralState>("idle");
  const [nPercent, setNPercent] = useState(0);
  const [nReport, setNReport] = useState<string>("");

  useEffect(() => {
    neural.subscribe((s, p) => {
      setNState(s);
      setNPercent(p);
    });
    return () => neural.subscribe(null);
  }, [neural]);

  async function loadNatural() {
    const t0 = performance.now();
    const ok = await neural.start();
    setNReport(ok ? `Loaded in ${((performance.now() - t0) / 1000).toFixed(1)} s. Speed check: ${neural.factor.toFixed(2)}x (under 0.9 is fast enough to use live).` : neural.state === "slow" ? `This device is too slow for the natural voice (${neural.factor.toFixed(2)}x real time, it needs under 0.9), so Brownie keeps the browser voice here.` : "Could not load the natural voice here.");
  }

  /** Says the text with the natural voice and reports what came out: first-audio time, length, loudness. */
  async function playNatural() {
    if (!neural.ready) return;
    const player = new WebAudioPlayer();
    const parts = sentences(spoken);
    const t0 = performance.now();
    let first = 0;
    let seconds = 0;
    let sumSq = 0;
    let count = 0;
    let next = neural.generate(parts[0]);
    for (let i = 0; i < parts.length; i++) {
      const clip = await next;
      if (!first) first = performance.now() - t0;
      if (i + 1 < parts.length) next = neural.generate(parts[i + 1]);
      seconds += clip.samples.length / clip.rate;
      for (const v of clip.samples) {
        sumSq += v * v;
        count += 1;
      }
      await player.play(clip);
    }
    const total = (performance.now() - t0) / 1000;
    setNReport(`First sound after ${(first / 1000).toFixed(2)} s. ${seconds.toFixed(1)} s of speech, loudness (RMS) ${Math.sqrt(sumSq / Math.max(1, count)).toFixed(3)}. Whole line took ${total.toFixed(1)} s.`);
  }

  useEffect(() => {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!synth) return setSupported(false);
    const read = () => setVoices(synth.getVoices());
    read();
    synth.addEventListener?.("voiceschanged", read);
    return () => {
      synth.removeEventListener?.("voiceschanged", read);
      synth.cancel();
    };
  }, []);

  // ---- microphone check ----
  const [mic, setMic] = useState<{ api: boolean; blocked: boolean; secure: boolean; agent: string; perm: string } | null>(null);
  const [micLog, setMicLog] = useState<string[]>([]);
  const [micListening, setMicListening] = useState(false);

  useEffect(() => {
    const r = listenReport();
    setMic({ ...r, perm: "unknown" });
    const q = (navigator as unknown as { permissions?: { query(d: { name: string }): Promise<{ state: string }> } }).permissions;
    q?.query({ name: "microphone" })
      .then((p) => setMic((m) => (m ? { ...m, perm: p.state } : m)))
      .catch(() => undefined);
  }, []);

  function testMic() {
    setMicLog([]);
    const say = (line: string) => setMicLog((l) => [...l, line]);
    const l = new Listener(lang);
    setMicListening(true);
    say("Listening... say a short sentence now.");
    l.start({
      onInterim: (t) => say(`Heard (not final yet): ${t}`),
      onFinal: (t) => say(`Heard: "${t}"`),
      onError: (k: ListenError) =>
        say(
          k === "denied"
            ? "Error: the browser refused the microphone (permission blocked, or this browser has no way to ask)."
            : k === "network"
              ? "Error: the browser's speech service could not be reached (offline, blocked, or this browser has no speech service)."
              : k === "silent"
                ? "Nothing was heard. Check the right microphone is selected and try again."
                : "Error: the browser could not listen.",
        ),
      onEnd: () => {
        setMicListening(false);
        say("The microphone is closed.");
      },
    });
  }

  const best = useMemo(() => pickVoice(voices, lang), [voices, lang]);
  const spoken = useMemo(() => applyLexicon(speakable(text), lang), [text, lang]);
  const ranked = useMemo(() => [...voices].map((v) => ({ v, score: voiceScore(v, lang) })).sort((a, b) => b.score - a.score), [voices, lang]);

  function play(voice: SpeechSynthesisVoice | null) {
    const synth = window.speechSynthesis;
    synth.cancel();
    for (const part of sentences(spoken)) {
      const u = new SpeechSynthesisUtterance(part);
      if (voice) {
        u.voice = voice;
        u.lang = voice.lang;
      }
      u.rate = rate;
      synth.speak(u);
    }
  }

  if (!supported) return <main className="jv"><p>This browser cannot speak. Try Chrome or Edge.</p></main>;

  return (
    <main className="jv-voicetest" style={{ maxWidth: 860, margin: "0 auto", padding: "24px 16px 48px", color: "var(--c-text)", fontFamily: "var(--ff-body, system-ui)" }}>
      <h1 style={{ fontSize: "1.3rem", margin: "0 0 4px" }}>Voice test</h1>
      <p style={{ color: "var(--c-muted)", margin: "0 0 16px" }}>
        Brownie picks the best installed voice for the language ({lang}). Nothing is recorded or sent. Try Microsoft Edge for the best free voices.
      </p>
      <label htmlFor="vt-text" style={{ fontWeight: 600 }}>What to say</label>
      <textarea id="vt-text" value={text} onChange={(e) => setText(e.target.value)} rows={3} style={{ width: "100%", margin: "6px 0 8px", padding: 10, borderRadius: 12, border: "1px solid var(--c-line)", background: "var(--c-surface)", color: "var(--c-text)", font: "inherit" }} />
      <p style={{ margin: "0 0 8px" }}>
        <strong>Brownie says:</strong> <span data-testid="vt-spoken">{spoken}</span>
      </p>
      <p style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", margin: "0 0 16px" }}>
        <button type="button" onClick={() => play(best)} style={{ padding: "10px 18px", borderRadius: "var(--r-pill)", border: 0, background: "var(--c-accent)", color: "var(--c-accent-fg)", font: "inherit", fontWeight: 700, cursor: "pointer" }}>
          Play with Brownie's pick
        </button>
        <label>
          Speed {rate.toFixed(2)}{" "}
          <input type="range" min={0.7} max={1.3} step={0.01} value={rate} onChange={(e) => setRate(Number(e.target.value))} />
        </label>
        <span data-testid="vt-best">{best ? `Brownie's pick: ${best.name} (${best.lang})` : "No voice found for this language; the browser default is used."}</span>
      </p>
      <section aria-label="Microphone check" data-testid="vt-mic" style={{ margin: "0 0 20px", padding: 14, border: "1px solid var(--c-line)", borderRadius: 14, background: "var(--c-surface)" }}>
        <h2 style={{ fontSize: "1rem", margin: "0 0 6px" }}>Microphone check</h2>
        {mic ? (
          <ul style={{ margin: "0 0 10px", paddingLeft: 18 }}>
            <li>Speech recognition in this browser: <strong>{mic.api ? "yes" : "NO (use Chrome or Edge)"}</strong></li>
            <li>Blocked here (embedded browser such as a code editor's preview, or Brave): <strong>{mic.blocked ? "YES, the mic is hidden on purpose" : "no"}</strong></li>
            <li>Secure page (needed for the microphone): <strong>{mic.secure ? "yes" : "NO"}</strong></li>
            <li>Microphone permission: <strong>{mic.perm}</strong> (needs to be "granted" or "prompt")</li>
            <li style={{ color: "var(--c-muted)", wordBreak: "break-all" }}>Browser: {mic.agent}</li>
          </ul>
        ) : null}
        <button type="button" onClick={testMic} disabled={micListening} data-testid="vt-mic-test" style={{ padding: "8px 16px", borderRadius: "var(--r-pill)", border: "1px solid var(--c-line)", background: "transparent", color: "var(--c-text)", font: "inherit", cursor: "pointer" }}>
          {micListening ? "Listening..." : "Test the microphone"}
        </button>
        <ul data-testid="vt-mic-log" style={{ margin: "10px 0 0", paddingLeft: 18 }}>
          {micLog.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      </section>
      <section aria-label="Natural voice" style={{ margin: "0 0 20px", padding: 14, border: "1px solid var(--c-line)", borderRadius: 14, background: "var(--c-surface)" }}>
        <h2 style={{ fontSize: "1rem", margin: "0 0 6px" }}>Natural voice (on this device, English)</h2>
        <p style={{ margin: "0 0 10px", color: "var(--c-muted)" }}>
          Downloads once (about {DOWNLOAD_MB} MB), then works without internet and sends nothing anywhere.
        </p>
        <p style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", margin: 0 }}>
          <button type="button" onClick={() => void loadNatural()} disabled={nState === "loading" || nState === "ready" || nState === "slow"} data-testid="vt-load" style={{ padding: "8px 16px", borderRadius: "var(--r-pill)", border: "1px solid var(--c-line)", background: "transparent", color: "var(--c-text)", font: "inherit", cursor: "pointer" }}>
            {nState === "ready" ? "Loaded" : nState === "slow" ? "Too slow here" : nState === "loading" ? `Loading ${nPercent}%` : "Load the natural voice"}
          </button>
          <button type="button" onClick={() => void playNatural()} disabled={nState !== "ready"} data-testid="vt-play-natural" style={{ padding: "8px 16px", borderRadius: "var(--r-pill)", border: 0, background: "var(--c-accent)", color: "var(--c-accent-fg)", font: "inherit", fontWeight: 700, cursor: "pointer" }}>
            Play with the natural voice
          </button>
          <span data-testid="vt-neural-state">{nState}</span>
        </p>
        <p data-testid="vt-neural-result" style={{ margin: "10px 0 0" }}>{nReport}</p>
      </section>
      <h2 style={{ fontSize: "1rem", margin: "0 0 8px" }}>All voices ({voices.length})</h2>
      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 6 }}>
        {ranked.map(({ v, score }) => (
          <li key={`${v.name}-${v.lang}`} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 12px", border: "1px solid var(--c-line)", borderRadius: 12, background: v === best ? "color-mix(in srgb, var(--c-accent) 12%, var(--c-surface))" : "var(--c-surface)" }}>
            <button type="button" onClick={() => play(v)} aria-label={`Play ${v.name}`} style={{ padding: "6px 14px", borderRadius: "var(--r-pill)", border: "1px solid var(--c-line)", background: "transparent", color: "var(--c-text)", font: "inherit", cursor: "pointer" }}>
              Play
            </button>
            <span style={{ flex: 1, minWidth: 0 }}>
              {v.name} <span style={{ color: "var(--c-muted)" }}>({v.lang}, {v.localService ? "on this device" : "online"})</span>
            </span>
            <span style={{ color: "var(--c-muted)", fontVariantNumeric: "tabular-nums" }}>{score <= -1000 ? "other language" : `score ${score}`}</span>
          </li>
        ))}
      </ul>
    </main>
  );
}

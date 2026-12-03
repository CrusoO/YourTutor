/**
 * Brownie's voice. Three engines behind one control, tried in this order:
 *  - a pre-recorded line (see narration.ts): the authored sentences of the explainer scenes, spoken once offline with the natural
 *    voice and shipped as small audio files, so every device hears the same warm voice at once;
 *  - the on-device natural voice (see neural.ts) once the learner has downloaded it, English only;
 *  - the browser's own voice only when a build switches it on (allowBrowserVoice); by default Brownie stays silent rather than sound robotic.
 * Either way text is said the way people say it, one sentence at a time. Voice replies are on by themselves; the learner can
 * say "turn off the voice" (browsers need a tap or a key first). Nothing is recorded or sent.
 * It also reports when it starts and finishes talking, which the stop control and "Talk mode" (mic reopens) use. Every
 * browser feature is guarded, so a browser without speech simply stays silent.
 */
import { applyLexicon } from "./lexicon";
import { AudioElementPlayer, type ClipPlayer, type NarrationClips } from "./narration";
import type { LiveVoice } from "./live-voice";
import { vlog } from "./voice-debug";
import { WebAudioPlayer, type NeuralVoice, type Player } from "./neural";
import { pickVoice, sentences, speakable } from "./voice";

/** One thing for Brownie to say. `lines` (with `onLine`) are the separate sentences of a reply, so a pointer can follow them. */
interface Item {
  text: string;
  lines?: string[];
  onLine?: (i: number) => void;
}

/** A line that has been "active" this long is treated as stuck, so one lost event can never block everything after it. */
const STALE_MS = 90_000;

export class Speaker {
  private on = false;
  private active = false;
  private gen = 0; // a stop or a new start ends the old utterance; only the newest utterance's events count
  private onSpeaking: ((speaking: boolean) => void) | null = null;
  private onIdle: (() => void) | null = null;
  private neural: NeuralVoice | null = null;
  private player: Player | null = null;
  private readonly makePlayer: () => Player;
  private live: LiveVoice | null = null;
  private held = false; // while a question is open (the voice notice), nothing is spoken; the latest line waits
  private heldItem: Item | null = null;
  private queue: Item[] = []; // Brownie's own lines wait their turn: a line never cuts off another
  private startedAt = 0;
  private clips: NarrationClips | null = null;
  private clipPlayer: ClipPlayer | null = null;
  private browserVoice = false; // the browser's own robotic voice is off: a line with no recording and no natural voice stays silent
  private rate = 1; // 1 is normal; a learner can ask for slower, and it is kept on the device
  private makeClipPlayer: () => ClipPlayer = () => new AudioElementPlayer();

  constructor(
    private readonly synth: SpeechSynthesis | undefined,
    private readonly lang: string,
    makePlayer: () => Player = () => new WebAudioPlayer(),
  ) {
    this.makePlayer = makePlayer;
  }

  get available(): boolean {
    return !!this.synth;
  }
  get enabled(): boolean {
    return this.on;
  }
  get speaking(): boolean {
    return this.active;
  }
  /** True when the next line will be said by the on-device natural voice. */
  get natural(): boolean {
    return this.usesNeural();
  }

  /** `onSpeaking` fires when talking starts or stops; `onIdle` only when a line ends naturally (not when it is cut off). */
  subscribe(handlers: { onSpeaking?: (speaking: boolean) => void; onIdle?: () => void }): void {
    this.onSpeaking = handlers.onSpeaking ?? null;
    this.onIdle = handlers.onIdle ?? null;
  }

  set(on: boolean): void {
    this.on = on;
    if (!on) this.stop();
  }

  /** Lets the browser's own voice speak lines that have no recording. Off unless a build or test turns it on. */
  allowBrowserVoice(on: boolean): void {
    this.browserVoice = on;
  }

  /** How fast Brownie speaks, for live and recorded lines alike. */
  setRate(rate: number): void {
    this.rate = rate;
    this.clipPlayer?.setRate?.(rate);
  }

  /** Gives the speaker the recorded lines. `player` is for tests. */
  useClips(clips: NarrationClips | null, player?: () => ClipPlayer): void {
    this.clips = clips;
    if (player) this.makeClipPlayer = player;
  }

  /** Gives the speaker the natural voice. It is used for English once it is ready; until then the browser voice speaks. */
  useNeural(voice: NeuralVoice | null): void {
    this.neural = voice;
  }

  /** Gives the speaker a made-to-order natural voice for lines with no recording. Silent, never robotic, when it cannot speak. */
  useLive(voice: LiveVoice | null): void {
    this.live = voice;
  }

  /**
   * Says a reply made of separate lines and tells the page when each one starts, so a pointer can move to what the line names.
   * With the made-to-order voice the moment is exact (the line starts playing). With any other voice it is an estimate from the
   * number of words, because those engines do not report where they are.
   */
  sayLines(lines: string[], onLine: (i: number) => void): void {
    this.submit({ text: lines.join(" "), lines, onLine });
  }

  /** True when this line would be heard by some voice: the made-to-order voice, a recording, the natural voice, or the browser voice if allowed. */
  willSpeak(text: string): boolean {
    if (!this.on) return false;
    const english = this.lang.toLowerCase().split("-")[0] === "en";
    const browser = this.browserVoice && !!this.synth && typeof SpeechSynthesisUtterance !== "undefined";
    return !!(this.live?.ready || (english && this.clips?.lookup(text)) || this.usesNeural() || browser);
  }

  /** Holds speech while the learner is deciding about the made-to-order voice, so the welcome is spoken in the voice they choose. */
  holdSpeech(on: boolean): void {
    this.held = on;
    if (!on && this.heldItem) {
      const item = this.heldItem;
      this.heldItem = null;
      this.submit(item);
    }
  }

  private usesNeural(): boolean {
    return !!this.neural?.ready && this.lang.toLowerCase().split("-")[0] === "en";
  }

  say(text: string): void {
    this.submit({ text });
  }

  /**
   * A line from Brownie. Lines never cut each other off: one that arrives while another is being said waits its turn, so the
   * learner hears everything that appears on the screen, in order. Only stop() (the learner typing, Stop, a new question) clears
   * what is waiting.
   */
  private submit(item: Item): void {
    if (!this.on || !item.text.trim()) return;
    // A line said before the page has finished loading is cut off by the page's own start-up, so it waits for the load, then a short settle.
    if (typeof document !== "undefined" && document.readyState !== "complete") {
      window.addEventListener("load", () => setTimeout(() => this.submit(item), 600), { once: true });
      return;
    }
    if (this.held) {
      vlog("say-held", "waiting for the voice question");
      this.heldItem = item;
      return;
    }
    if (this.active && Date.now() - this.startedAt < STALE_MS) {
      this.queue.push(item);
      vlog("say-queued", `chars=${item.text.length} waiting=${this.queue.length}`);
      return;
    }
    this.start(item);
  }

  private start(item: Item): void {
    const text = item.text;
    const english = this.lang.toLowerCase().split("-")[0] === "en";
    // one voice: when the made-to-order voice is on it says every line, recorded or not (the recordings are the fallback)
    const clip = english && !this.live?.ready ? this.clips?.lookup(text) : null;
    vlog("say", `live=${!!this.live?.ready} recording=${!!clip} natural=${this.usesNeural()} browser=${this.browserVoice} chars=${text.length} lines=${item.lines?.length ?? 1}`);
    if (!clip && !this.live?.ready && !this.usesNeural() && (!this.browserVoice || !this.synth || typeof SpeechSynthesisUtterance === "undefined")) {
      if (item.lines && item.onLine) this.estimate(item.lines, item.onLine, this.gen); // silent, but the pointer still follows
      const next = this.queue.shift(); // nothing can say this one: go on to the next that is waiting
      if (next) this.start(next);
      return;
    }
    const mine = ++this.gen;
    this.cancelAll();
    this.setActive(true);
    this.startedAt = Date.now();
    if (item.lines && item.onLine) {
      if (this.live?.ready) {
        void this.sayMade(item.lines.map((l) => applyLexicon(speakable(l), this.lang)), mine, item.onLine);
        return;
      }
      this.estimate(item.lines, item.onLine, mine);
    }
    if (clip) void this.sayClip(clip.url, text, mine);
    else this.sayLive(text, mine);
  }

  /** The moment each line starts, estimated from its length, for voices that do not report where they are. */
  private estimate(lines: string[], onLine: (i: number) => void, mine: number): void {
    let words = 0;
    lines.forEach((line, i) => {
      const at = Math.round((words / 2.6) * 1000);
      words += line.split(/\s+/).filter(Boolean).length;
      setTimeout(() => {
        if (this.gen === mine) onLine(i);
      }, at);
    });
  }

  /** A line ended on its own: the next waiting one starts at once (no gap, no flicker); with none waiting, Brownie is quiet. */
  private finishLine(): void {
    const next = this.queue.shift();
    if (next) {
      this.start(next);
      return;
    }
    this.setActive(false);
    this.onIdle?.();
  }

  /** A line with no recording: the natural voice if it is ready, otherwise the browser's voice. */
  private sayLive(text: string, mine: number): void {
    const parts = sentences(applyLexicon(speakable(text), this.lang));
    if (this.live?.ready) void this.sayMade(parts, mine);
    else if (this.usesNeural()) void this.sayNeural(parts, mine);
    else this.sayBrowser(parts, mine, 0);
  }

  /** A recorded line. If the file cannot be played (missing, blocked, a bad connection) the line is spoken live instead. */
  private async sayClip(url: string, text: string, mine: number): Promise<void> {
    if (!this.clipPlayer) {
      this.clipPlayer = this.makeClipPlayer();
      this.clipPlayer.setRate?.(this.rate);
    }
    const result = await this.clipPlayer.play(url);
    if (mine !== this.gen || result === "stopped") return;
    if (result === "failed") return this.sayLive(text, mine);
    this.finishLine();
  }

  /** Sentences made to order, all requested together and played in order. A sentence that cannot be made is skipped in silence. */
  private async sayMade(parts: string[], mine: number, onPart?: (i: number) => void): Promise<void> {
    const live = this.live;
    if (!live) return;
    if (!this.clipPlayer) {
      this.clipPlayer = this.makeClipPlayer();
      this.clipPlayer.setRate?.(this.rate);
    }
    // Ask for the next sentences a little ahead, not all at once: a burst of requests made every one slow, so the first line
    // arrived late and the later ones timed out. Two ahead keeps the next sentence ready without crowding the service.
    const AHEAD = 2;
    const made: Promise<string | null>[] = [];
    const ask = (i: number) => {
      if (i < parts.length && !made[i]) made[i] = live.url(parts[i], this.lang);
    };
    for (let k = 0; k <= AHEAD; k++) ask(k);
    for (let i = 0; i < parts.length; i++) {
      ask(i);
      let url = await made[i];
      if (mine !== this.gen) return;
      if (!url && live.ready) {
        // one more try: a single slow or dropped request must not leave a hole in what she says
        vlog("live-line-retry", `line ${i}`);
        url = await live.url(parts[i], this.lang);
        if (mine !== this.gen) return;
      }
      ask(i + 1 + AHEAD);
      onPart?.(i); // the line is about to be heard: the page can point at what it names
      if (!url) {
        vlog("live-line-silent", `line ${i}: no audio (budget, language or the service said no)`);
        continue;
      }
      const result = await this.clipPlayer.play(url);
      if (result === "failed") vlog("live-line-failed", `line ${i}: the browser could not play it`);
      if (mine !== this.gen || result === "stopped") return;
    }
    this.finishLine();
  }

  /** The natural voice: the next sentence is made while the current one plays, so there is no gap between them. */
  private async sayNeural(parts: string[], mine: number): Promise<void> {
    const voice = this.neural;
    if (!voice) return;
    this.player ??= this.makePlayer();
    let pending = voice.generate(parts[0]);
    for (let i = 0; i < parts.length; i++) {
      let clip;
      try {
        clip = await pending;
      } catch {
        // The natural voice failed: the browser voice finishes the line, so Brownie is never silent.
        if (mine === this.gen) this.sayBrowser(parts, mine, i);
        return;
      }
      if (mine !== this.gen) return;
      if (i + 1 < parts.length) pending = voice.generate(parts[i + 1]);
      pending.catch(() => undefined); // handled when it is awaited
      await this.player.play(clip);
      if (mine !== this.gen) return;
    }
    this.finishLine();
  }

  private sayBrowser(parts: string[], mine: number, from: number): void {
    if (!this.browserVoice || !this.synth || typeof SpeechSynthesisUtterance === "undefined") {
      this.finishLine();
      return;
    }
    try {
      const voice = this.bestVoice();
      const next = (i: number) => {
        if (mine !== this.gen) return; // a newer line (or Stop) took over
        const utterance = new SpeechSynthesisUtterance(parts[i]);
        utterance.lang = voice?.lang ?? this.lang;
        if (voice) utterance.voice = voice;
        utterance.rate = 0.97 * this.rate;
        utterance.pitch = 1;
        const last = i === parts.length - 1;
        utterance.onend = () => {
          if (mine !== this.gen) return;
          if (!last) return next(i + 1);
          this.finishLine();
        };
        utterance.onerror = () => {
          if (mine !== this.gen) return;
          this.finishLine();
        };
        this.synth?.speak(utterance);
      };
      next(from);
    } catch {
      this.finishLine();
    }
  }

  /**
   * The browser voice for the whole session. It is chosen once, from the installed list, and then kept: picking again on every line let
   * the voice change when the list arrived late, so Brownie sounded like a different person from one line to the next.
   */
  private lockedVoice: SpeechSynthesisVoice | null | undefined;
  private bestVoice(): SpeechSynthesisVoice | null {
    if (this.lockedVoice !== undefined) return this.lockedVoice;
    try {
      const voices = this.synth?.getVoices?.() ?? [];
      if (!voices.length) return null; // not loaded yet: say nothing locked, so the next line can pick once they are
      this.lockedVoice = pickVoice(voices, this.lang);
      return this.lockedVoice;
    } catch {
      return null;
    }
  }

  private cancelAll(): void {
    try {
      this.synth?.cancel?.();
    } catch {
      /* nothing to cancel */
    }
    this.player?.stop();
    this.clipPlayer?.stop();
  }

  stop(): void {
    this.gen++;
    this.queue = []; // what was waiting is dropped too: the learner interrupted
    this.cancelAll();
    this.setActive(false);
  }

  private setActive(next: boolean): void {
    if (this.active === next) return;
    this.active = next;
    this.onSpeaking?.(next);
  }
}

/**
 * A very soft sound while Brownie is working out an answer, so the wait feels like someone thinking rather than a dead line: a low warm hum
 * that swells and fades, with an occasional tiny "tink". It is made on the device from a few sine waves (no recording, no voice, nothing sent
 * anywhere), it is far quieter than her voice, and it fades out the moment the answer is ready. Where the browser has no audio, it is silent.
 */
export interface ThinkingSound {
  stop(): void;
}

type AudioCtor = typeof AudioContext;

const VOLUME = 0.035; // well under her voice
const FADE_IN = 0.5;
const FADE_OUT = 0.25;

export function startThinkingSound(): ThinkingSound | null {
  if (typeof window === "undefined") return null;
  const Ctor: AudioCtor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    const ctx = new Ctor();
    void ctx.resume?.();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0, ctx.currentTime);
    master.gain.linearRampToValueAtTime(VOLUME, ctx.currentTime + FADE_IN);
    master.connect(ctx.destination);

    // the hum: two close notes that beat slowly, with a slow swell
    const hum = ctx.createGain();
    hum.gain.value = 0.7;
    hum.connect(master);
    const oscs: OscillatorNode[] = [];
    for (const f of [196, 246.9]) {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      o.connect(hum);
      o.start();
      oscs.push(o);
    }
    const swell = ctx.createOscillator();
    const swellDepth = ctx.createGain();
    swell.frequency.value = 0.35;
    swellDepth.gain.value = 0.35;
    swell.connect(swellDepth).connect(hum.gain);
    swell.start();
    oscs.push(swell);

    // a soft "tink" now and then
    const tinks = [659.3, 783.99, 587.3];
    let n = 0;
    const tink = () => {
      const t = ctx.currentTime;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = tinks[n++ % tinks.length];
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.5, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.7);
      o.connect(g).connect(master);
      o.start(t);
      o.stop(t + 0.75);
    };
    const first = setTimeout(tink, 900);
    const every = setInterval(tink, 2300);

    let done = false;
    return {
      stop() {
        if (done) return;
        done = true;
        clearTimeout(first);
        clearInterval(every);
        try {
          const t = ctx.currentTime;
          master.gain.cancelScheduledValues(t);
          master.gain.setValueAtTime(master.gain.value, t);
          master.gain.linearRampToValueAtTime(0, t + FADE_OUT);
          setTimeout(() => {
            for (const o of oscs) {
              try {
                o.stop();
              } catch {
                /* already stopped */
              }
            }
            void ctx.close?.();
          }, FADE_OUT * 1000 + 60);
        } catch {
          /* the sound is a nicety; never let it break the answer */
        }
      },
    };
  } catch {
    return null;
  }
}

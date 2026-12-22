"use client";

import { useRef, useState } from "react";
import { legalLinks, legalNavLabel } from "@/lib/legal-copy";
import { INDEPENDENCE_FOOTER } from "@/lib/independence";
import { heroCheck } from "./landing-extras";
import { CircuitFrame, HeartDrawing, MicIcon, PictureFigure, PlayIcon, StepLines, VoiceWave } from "./LandingArt";
import { LandingHeader } from "./LandingHeader";
import styles from "./Landing.module.css";

const NOTE = "No sign-up. Brownie is an AI and can make mistakes.";

type WayId = "picture" | "video" | "steps" | "talk";
const WAYS: ReadonlyArray<readonly [WayId, string]> = [
  ["picture", "Picture"],
  ["video", "Video"],
  ["steps", "Steps"],
  ["talk", "Talk"],
];

/** "Show me as": one frame, four ways. Arrow keys move between the tabs. */
function ShowMeAs() {
  const [way, setWay] = useState<WayId>("video");
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);
  const move = (e: React.KeyboardEvent, at: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const to = e.key === "Home" ? 0 : e.key === "End" ? WAYS.length - 1 : (at + step + WAYS.length) % WAYS.length;
    setWay(WAYS[to]![0]);
    tabs.current[to]?.focus();
  };
  return (
    <div className={styles.frameCard} data-testid="hero-frame">
      <div role="tablist" aria-label="Show me as" className={styles.tabs}>
        {WAYS.map(([id, text], at) => (
          <button
            key={id}
            ref={(el) => {
              tabs.current[at] = el;
            }}
            type="button"
            role="tab"
            id={`way-tab-${id}`}
            aria-selected={way === id}
            aria-controls="way-panel"
            tabIndex={way === id ? 0 : -1}
            className={styles.tab}
            onClick={() => setWay(id)}
            onKeyDown={(e) => move(e, at)}
          >
            {text}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="way-panel" aria-labelledby={`way-tab-${way}`}>
        {way === "picture" ? <PictureFigure /> : null}
        {way === "video" ? <CircuitFrame /> : null}
        {way === "steps" ? (
          <div className={styles.stageBox}>
            <StepLines />
          </div>
        ) : null}
        {way === "talk" ? <VoiceWave /> : null}
      </div>
      <p className={styles.sampleNote}>{heroCheck.scripted}</p>
    </div>
  );
}

type Pace = "Slower" | "Normal";
type Words = "Simpler" | "Normal";

/** Pace and Words change the line under the sample chat; Hindi is shown as coming. */
function VoiceSection() {
  const [pace, setPace] = useState<Pace>("Slower");
  const [words, setWords] = useState<Words>("Simpler");
  const chip = (group: string, value: string, on: boolean, set: () => void) => (
    <button key={value} type="button" className={styles.chip} aria-pressed={on} onClick={set} data-testid={`voice-${group}-${value.toLowerCase()}`}>
      {value}
    </button>
  );
  return (
    <section id="voice" className={styles.band} aria-labelledby="voice-title">
      <div className={styles.split}>
        <div>
          <h2 id="voice-title" className={styles.h2}>A voice that talks the way you like.</h2>
          <p className={styles.body}>Slower or quicker. Simpler words when you need them. Say “say that again, simpler” and it does, with an everyday example.</p>
          <div className={styles.controls}>
            <div className={styles.controlRow} role="group" aria-label="Pace">
              <span className={styles.controlLabel} aria-hidden="true">Pace</span>
              {chip("pace", "Slower", pace === "Slower", () => setPace("Slower"))}
              {chip("pace", "Normal", pace === "Normal", () => setPace("Normal"))}
            </div>
            <div className={styles.controlRow} role="group" aria-label="Words">
              <span className={styles.controlLabel} aria-hidden="true">Words</span>
              {chip("words", "Simpler", words === "Simpler", () => setWords("Simpler"))}
              {chip("words", "Normal", words === "Normal", () => setWords("Normal"))}
            </div>
            <div className={styles.controlRow} role="group" aria-label="Language">
              <span className={styles.controlLabel} aria-hidden="true">Language</span>
              <button type="button" className={styles.chip} aria-pressed="true">English</button>
              <button type="button" className={styles.chip} disabled data-testid="voice-hindi">हिन्दी · coming</button>
            </div>
          </div>
        </div>
        <div className={styles.chat}>
          <p className={styles.bubbleYou}>Say that again, simpler?</p>
          <p className={styles.bubbleBrownie}>Sure. Think of the cell as a pump and each resistor as a narrow pipe. In a single loop, every drop of water goes through every pipe. So the current is the same everywhere.</p>
          <div className={styles.listening}>
            <span className={styles.mic}><MicIcon /></span>
            <span data-testid="voice-status">Listening · {pace.toLowerCase()} · {words.toLowerCase()} words</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function HeartSection() {
  const [xray, setXray] = useState(true);
  const [focus, setFocus] = useState(true);
  return (
    <section className={styles.split} aria-labelledby="heart-title">
      <div className={styles.heartBox}>
        <HeartDrawing xray={xray} focus={focus} />
      </div>
      <div>
        <h2 id="heart-title" className={styles.h2}>And some things, you turn in your hands.</h2>
        <p className={styles.body}>Built in 3D from maths, so you can rotate it, see through it, and tap the part your question is about.</p>
        <div className={styles.heartControls}>
          <button type="button" className={styles.chip} aria-pressed={xray} onClick={() => setXray(!xray)} data-testid="heart-xray">X-ray</button>
          <button type="button" className={styles.chip} aria-pressed={focus} onClick={() => setFocus(!focus)} data-testid="heart-focus">Focus</button>
        </div>
      </div>
    </section>
  );
}

export default function BrownieLanding() {
  return (
    <main className={styles.landing} lang="en" data-testid="brownie-landing" aria-label="Brownie">
      <LandingHeader />

      <section className={styles.hero} aria-label="Brownie">
        <div data-testid="landing-hero-copy">
          <h1 className={styles.h1} data-testid="landing-wordmark">
            A tutor that learns <span className={styles.accent}>you</span> first.
          </h1>
          <p className={styles.lead}>It finds what you already know. Then it explains the rest your way: a picture, a short video made for your question, step by step, or out loud in a voice that talks like you want.</p>
          <div className={styles.actions}>
            <a className={`${styles.pill} ${styles.pillLarge}`} href="/brownie-chat">Try one question</a>
            <a className={styles.textLink} href="#ways">See it four ways →</a>
          </div>
          <p className={styles.note}>{NOTE}</p>
        </div>
        <ShowMeAs />
      </section>

      <section className={styles.band} aria-label="Robin">
        <div className={styles.bandInner}>
          <p className={styles.quote}>
            “Does everyone understand?” Robin nodded. <span className={styles.accent}>Robin didn’t.</span>
          </p>
          <p className={styles.quoteNote}>A class moves at one speed and explains one way. Robin needed it slower, with a picture, and from the step before.</p>
        </div>
      </section>

      <section className={styles.split} aria-labelledby="first-title">
        <div className={styles.question} data-testid="first-question">
          <p className={styles.eyebrow}>Step 1 · Brownie asks first</p>
          <p className={styles.qText}>If x² = 9, what is x?</p>
          <ul className={styles.options}>
            <li className={`${styles.option} ${styles.optionHit}`}><span>x = 3</span><span className={styles.optionTag}>forgot the negative root</span></li>
            <li className={styles.option}><span>x = 3 or x = −3</span></li>
            <li className={styles.option}><span>x = 4.5</span><span className={styles.optionTag}>halved instead of square root</span></li>
          </ul>
        </div>
        <div>
          <h2 id="first-title" className={styles.h2}>First it learns what you know.</h2>
          <p className={styles.body}>One small question, and each wrong choice points to a different slip. So it never re-teaches what you already have, and never skips the step you missed.</p>
        </div>
      </section>

      <section id="ways" className={styles.section} aria-labelledby="ways-title">
        <div className={styles.sectionInner}>
          <h2 id="ways-title" className={`${styles.h2} ${styles.sectionTitle}`}>Then it explains the same idea your way.</h2>
          <p className={styles.sectionLead}>One idea, Ohm’s law, four ways. Switch any time. Brownie remembers what worked for you, only if you let it.</p>
          <div className={styles.cards}>
            <div className={styles.card}>
              <PictureFigure className={styles.mini} />
              <h3 className={styles.cardTitle}>A picture</h3>
              <p className={styles.cardText}>Tap any part to ask about it.</p>
            </div>
            <div className={styles.card}>
              <div className={styles.mini} aria-hidden="true"><span className={styles.playDot}><PlayIcon /></span></div>
              <h3 className={styles.cardTitle}>A video made for you</h3>
              <p className={styles.cardText}>About a minute, narrated, built around your question and your gap.</p>
            </div>
            <div className={styles.card}>
              <div className={styles.miniSteps}><StepLines /></div>
              <h3 className={styles.cardTitle}>Step by step</h3>
              <p className={styles.cardText}>One line at a time. You try the next line.</p>
            </div>
            <div className={`${styles.card} ${styles.cardTalk}`}>
              <VoiceWave className={styles.mini} />
              <h3 className={styles.cardTitle}>Talk it through</h3>
              <p className={styles.cardText}>Ask out loud. It answers out loud, your way.</p>
            </div>
          </div>
        </div>
      </section>

      <VoiceSection />

      <HeartSection />

      <section id="why" className={styles.section} aria-labelledby="why-title">
        <div className={styles.sectionInner}>
          <h2 id="why-title" className={`${styles.h2} ${styles.sectionTitle}`}>Personal, on your terms.</h2>
          <p className={styles.sectionLead} style={{ marginBottom: 0 }}>Not “visual learner” labels. Brownie adapts to what you know, and lets you choose how it shows and says it.</p>
        </div>
      </section>

      <section className={styles.band} aria-labelledby="next-title">
        <div className={styles.closing}>
          <h2 id="next-title" className={styles.closingTitle}>
            Every question, explained <span className={styles.accent}>your way.</span>
          </h2>
          <p className={styles.closingLead}>Where Brownie is going, and where it is today.</p>
          <div className={styles.plan} data-testid="plan">
            <div className={styles.planCard}>
              <p className={styles.planLabel} style={{ color: "var(--c-accent-ink)" }}>Live now</p>
              <p>Asks first, then checks maths problems step by step, with pictures.</p>
            </div>
            <div className={styles.planCard}>
              <p className={styles.planLabel}>In testing</p>
              <p>Personalised explanation videos, the 3D heart and lungs, and the talking voice.</p>
            </div>
            <div className={`${styles.planCard} ${styles.planNext}`}>
              <p className={styles.planLabel} style={{ color: "var(--c-muted)" }}>Coming next</p>
              <p>Physics, Chemistry and Biology. A Hindi voice, checked by a native speaker. Nepali after that.</p>
            </div>
          </div>
          <div className={styles.closingAction}>
            <a className={`${styles.pill} ${styles.pillXL}`} href="/brownie-chat">Try one question</a>
            <p className={styles.note}>{NOTE}</p>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <nav aria-label={legalNavLabel} className={styles.footerLinks} data-testid="footer-legal">
            {legalLinks.map((link) => (
              <a key={link.id} href={link.href}>
                {link.label}
              </a>
            ))}
          </nav>
          <small className={styles.independence} data-testid="footer-independence">
            {INDEPENDENCE_FOOTER}
          </small>
        </div>
      </footer>
    </main>
  );
}

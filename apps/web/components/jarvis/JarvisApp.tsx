"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { copy } from "@/lib/jarvis/copy";
import { topicFromSearch } from "@/lib/chat/share";
import ImproveSwitch from "./ImproveSwitch";
import SignoffBadge from "./SignoffBadge";
import { opticsUnitOf } from "@/lib/jarvis/signoff/optics-unit";
import { unitOf } from "@/lib/jarvis/signoff/unit";
import { useImproveSend } from "./useImproveSend";
import { jarvisConverseEnabled, jarvisDemoEnabled, jarvisDoorsEnabled, jarvisHindiEnabled, jarvisListenEnabled, jarvisModelEnabled, jarvisNeuralVoiceEnabled, jarvisRecheckEnabled, jarvisVoiceEnabled } from "@/lib/flags";
import { currentLocale } from "@/lib/locale";
import { JARVIS_CSS } from "@/lib/jarvis/ui/css";
import BrownieHang from "./BrownieHang";
import ChatTop from "./ChatTop";
import Rail from "./Rail";
import { boardProgress, boardScript } from "@/lib/jarvis/ui/board-script";
import { BREAK_TICK_MS, shouldNudge } from "@/lib/jarvis/ui/break-nudge";
import { partInText } from "@/lib/jarvis/ui/part-in-text";
import { startRoute } from "@/lib/jarvis/ui/start-route";
import StageModes, { type StageMode } from "./StageModes";
import VideoStage from "./VideoStage";
import WhiteBoard from "./WhiteBoard";
import { readReply } from "@/lib/jarvis/ui/attempt";
import type { Helpline } from "@/lib/api";
import type { ConverseResult, ScreenCtx } from "@/lib/jarvis/converse";
import { httpFetchAudio, LiveVoice } from "@/lib/jarvis/ui/live-voice";
import { applyView, type ControlOp, DEFAULT_VIEW, opToCommand, type ViewState } from "@/lib/jarvis/ui/controls";
import { pauseBeat } from "@/lib/jarvis/ui/endpoint";
import { FILLER_DELAY_MS, pickFiller, wantsFiller } from "@/lib/jarvis/ui/fillers";
import { hintWords, isEcho, isEchoLoose, isInterrupt } from "@/lib/jarvis/ui/speech-pick";
import { guestFetch } from "@/lib/jarvis/ui/session";
import { hindiOn, readHindi, setHindi, writeHindi } from "@/lib/jarvis/language";
import { startVoiceDebug, vlog } from "@/lib/jarvis/ui/voice-debug";
import { isAskable, partSay } from "@/lib/jarvis/parts";
import { sceneProblem } from "@/lib/jarvis/scene/family";
import type { DrawResult } from "@/lib/jarvis/draw";
import { SCENES, sceneById } from "@/lib/jarvis/scene/library";
import { PROVENANCE_NOTE } from "@/lib/jarvis/scene/types";
import { CLASSES, matchSubject, matchTopic, subjectById, SUBJECTS, topicById, type SubjectId, type Topic, type TopicId } from "@/lib/jarvis/ui/curriculum";
import { screenCommand, type ScreenCommand } from "@/lib/jarvis/ui/commands";
import { buildDragMap } from "@/lib/jarvis/ui/drag";
import { Listener, listenSupported, type ListenError, type MicEngine } from "@/lib/jarvis/ui/listen";
import { DOWNLOAD_MB_ASR, LocalListener, localAsrCapable, localAsrSupports } from "@/lib/jarvis/ui/local-listen";
import { DOWNLOAD_MB, neuralCapable, type NeuralState } from "@/lib/jarvis/ui/neural";
import { CONVERSE_KEY, LIVE_VOICE_KEY, LOCAL_LISTEN_KEY, MIC_LANG_KEY, MIC_OK_KEY, NEURAL_KEY, PACE_KEY, readChoice, readFlag, readGender, SLOW_RATE, TUTOR_ON_KEY, VOICE_KEY, writeFlag, writeGender, type VoiceGender } from "@/lib/jarvis/ui/prefs";
import { LessonRunner } from "@/lib/jarvis/ui/runner";
import { Speaker } from "@/lib/jarvis/ui/speech";
import type { JarvisDeps } from "@/lib/jarvis/ui/deps";
import type { ScreenFn } from "@/lib/jarvis/ui/screen";
import type { ScopeFn } from "@/lib/jarvis/scope";
import type { Choice, FigureView, LearnerState, Lesson, ParsedProblem, Say } from "@/lib/jarvis/types";
import type { Session, SessionEvent } from "@/lib/jarvis/session-types";
import { isAskingPhase } from "@/lib/jarvis/ui/asking";
import { activeNotice } from "@/lib/jarvis/ui/notices";
import { REPORT_REASONS, type AnswerData, type AnswerResult } from "@/lib/jarvis/answer-types";
import type { AskResult } from "@/lib/jarvis/ask-types";
import ProgressTrack from "./ProgressTrack";
import Confidence, { type Sure } from "./Confidence";
import HomeCards from "./HomeCards";
import { helpIntent } from "@/lib/jarvis/ui/help-intent";
import { QUESTIONS, gapOf, gapsFound, summary, type ProbeQuestion } from "@/lib/jarvis/probe/light10";
import { ALL_GAPS as GAPS, twinForAny as twinFor } from "@/lib/jarvis/probe/registry";
import { opticsGapsFor } from "@/lib/jarvis/probe/optics-gaps";
import { seedFor } from "@/lib/jarvis/optics/seed";
import { gapOfAttempt, levelGaps, levelQuestion, nextRung, practiceFor, startRung, type Attempt } from "@/lib/jarvis/probe/level";
import type { Rung } from "@/lib/jarvis/probe/level-eq";
import { activeNotes, addNotes, forget, forgetAll, readNotes, recordCheck, type Note } from "@/lib/jarvis/probe/notebook";
import { daysUntilDue, dueNotes, recordSpacedCheck, sortedNotes, spacedActive, stepOf } from "@/lib/jarvis/probe/spacing";
import Starters from "./Starters";
import { emotionFor, MOOD_MS, SLEEPY_AFTER_MS, type Mood, statusKey } from "@/lib/jarvis/ui/emotion";
import { applyComfort, readComfort, saveComfort } from "@/lib/comfort";
import ActionBar, { type BarAction } from "./ActionBar";
import Composer, { type ComposerMode } from "./Composer";
import FigureCanvas from "./FigureCanvas";
import Scene3D from "./Scene3D";
import HeaderMenu from "./HeaderMenu";
import YourWay from "./YourWay";
import PhoneNav from "./PhoneNav";
import HintBar from "./HintBar";
import LearnerPanel from "./LearnerPanel";
import WordsPanel from "./WordsPanel";
import { Chips, historyText, Thread, type Msg } from "./Thread";
import { KNOWN_TOPIC_IDS, findGap, type Gap } from "@/lib/jarvis/scene/coverage";

/** Where the conversation is. The lesson itself (when there is one) is kept beside this, so an old lesson never leaks into a new turn. */
type Stage =
  | { k: "welcome" } // the warm start: which subject today?
  | { k: "topic"; subject: SubjectId }
  | { k: "focus"; topic: TopicId } // a problem I am stuck on, or my class flow?
  | { k: "class"; topic: TopicId }
  | { k: "idle" }
  | { k: "warm"; gap: string; q: ProbeQuestion } // the quick check from last time
  | { k: "level"; rung: Rung; history: Attempt[] } // the "where do I start" check on solving equations
  | { k: "probe"; q: number } // the three-question "where are you" check on Class 10 light
  | { k: "busy" }
  | { k: "missing"; problem: ParsedProblem }
  | { k: "confirm"; problem: ParsedProblem }
  | { k: "choose"; choices: Choice[] }
  | { k: "lesson" }
  | { k: "concept"; retry: boolean } // an idea question is waiting for the explicit "Ask Brownie" tap
  | { k: "gap"; gap: Gap; sent: boolean } // a topic we have not drawn yet: said honestly, no guessed picture
  | { k: "asking" }
  | { k: "answered" }
  | { k: "converse"; options: string[] } // Brownie asked a short either-or question after a live turn
  | { k: "nudged"; data: AnswerData } // the answer lane: one guiding question is shown; the checked answer waits behind "Show the answer"
  | { k: "revealed"; data: AnswerData; reported?: boolean }
  | { k: "reporting"; data?: AnswerData; back?: Stage } // "Report a mistake": reason chips only, no free text; `back` is where a chat or live-turn report returns to
  | { k: "answer_blocked"; reason: "signup" | "agreement" } // guest, or signed in without the AI item: one button leads on
  | { k: "answer_failed"; text: string }; // the answer lane could not answer: one tap tries again

const say = (key: string, params?: Record<string, string | number>): Say => (params ? { key, params } : { key });
const PRESS_DENY = new Set(["team", "ask", "draw"]); // tell the team (sends a topic id), ask Brownie's AI, draw a model-written picture
const BEAT_SPEECH_CAP_MS = 30000; // a beat never waits more than this for the voice, so a stuck voice cannot freeze a lesson
const SEND_BEAT_MS = 600; // the visible pause between a typed-in-place message and sending it, so the learner can still change it
const MIC_SEND_BEAT_MS = 1300; // after speech, a longer natural pause: people stop mid-thought, and a half-sentence must not be sent
const MIC_IDLE_LIMIT_MS = 15 * 60 * 1000; // a mic left on with nobody speaking for this long switches itself off (privacy, battery)
const MIC_FAST_FAIL_MS = 600; // a listening round that ends this fast without a word counts as a failed start
const MIC_MAX_FAST_FAILS = 5; // this many in a row and it stops and says so, instead of looping
const COMMAND_WORDS = "picture board whiteboard video zoom spin rotate still steady labels names hint continue replay another practice numbers dark light mode listening microphone slower faster voice steps explain draw show hide stop";
const HELP_PHASES = ["predict", "test", "attempt", "explore"];
const MAX_CHECKS = 3; // new-numbers checks asked after a shaky lesson before Brownie says "let us come back to this later"

function reducedMotion(): boolean {
  try {
    return document.documentElement.dataset.motion === "reduce" || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}
/** Word-by-word text only where a voice is on and motion is not reduced; everywhere else the whole line shows at once. */
function streamingOk(): boolean {
  return !reducedMotion();
}
function coarsePointer(): boolean {
  try {
    return !!window.matchMedia?.("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}

export default function JarvisApp({ deps }: { deps: JarvisDeps }) {
  const [on, setOn] = useState(true);
  const [voice, setVoice] = useState(false);
  const [voiceReady, setVoiceReady] = useState(false); // read after mount so the first render matches the server
  const [micReady, setMicReady] = useState(false);
  const [streamOk, setStreamOk] = useState(false); // read after mount, like voiceReady
  const [partColors, setPartColors] = useState<Record<string, string>>({}); // the colour of each part of the picture on screen
  const [speaking, setSpeaking] = useState(false);
  const [holdThinking, setHoldThinking] = useState(false); // the face keeps "thinking" from the reply until the voice begins, so there is no dead moment
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nudgeRef = useRef<() => boolean>(() => false);
  const boardMax = useRef({ key: "", lines: 0, answer: false }); // the most of the worked solution that has been on the board, so lines never vanish
  const [listening, setListening] = useState(false);
  // Brownie's face: a short mood after something happens, and sleepy when nothing has happened for a while
  const [mood, setMood] = useState<Mood | null>(null);
  const [slow, setSlow] = useState(false); // "Slower" in Your way: read after mount, kept on this device
  const [idle, setIdle] = useState(false);
  const moodTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function flash(m: Mood) {
    setMood(m);
    if (moodTimer.current) clearTimeout(moodTimer.current);
    moodTimer.current = setTimeout(() => setMood(null), MOOD_MS);
  }
  const [micNotice, setMicNotice] = useState(false);
  const [localOffer, setLocalOffer] = useState(false); // the offer to listen on this device
  const [localPct, setLocalPct] = useState<number | null>(null);
  const [neuralOffer, setNeuralOffer] = useState(false); // the one-time offer to download the natural voice
  const [neuralPct, setNeuralPct] = useState<number | null>(null); // download progress while it loads
  const drawOff = useRef(false); // the server said model-drawn pictures are switched off: stop promising them
  const [boardOpen, setBoardOpen] = useState(false); // the side panel was opened on its own (a blank whiteboard), with no lesson behind it
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW); // how the open picture looks: turning or still, how far in, name tags
  const submitAt = useRef(0); // when the learner's message was sent, to measure how long until Brownie is heard
  const lastFiller = useRef(-1); // the thinking sound used last time, so it is never the same twice in a row
  const pressRef = useRef<BarAction[]>([]); // the buttons that were on screen when the learner asked, for "press" requests
  const [pointAt, setPointAt] = useState<{ id: string; n: number } | null>(null); // Brownie is pointing at a part: the guide spark flies to it
  const pointN = useRef(0);
  const silentAsked = useRef(false); // asked once this visit when a line had no voice to be heard in
  const silentLine = useRef<string | null>(null); // that line, said when the learner turns the voice on
  const [converseYes, setConverseYes] = useState(false); // the learner agreed to talk with Brownie's AI (the line under the box says so)
  const [converseAsk, setConverseAsk] = useState<string | null>(null); // the words waiting while the learner answers the AI-conversation notice
  const [liveOffer, setLiveOffer] = useState(false); // the one-time notice before the made-to-order voice is used
  const [notes, setNotes] = useState<Note[]>([]);
  const [sure, setSure] = useState<Sure | null>(null); // "how sure are you?" for the first answer of a lesson (optional)
  const sureUsed = useRef(false); // asked once per lesson
  const calib = useRef<{ sure: Sure; correct?: boolean } | null>(null);
  const calibLine = useRef<Say | null>(null); // said right after Brownie's own reply to the first answer, so it reads in order
  const [sorted, setSorted] = useState<Note[]>([]); // ideas that passed all three spaced checks (only with the doors on)
  const probeAnswers = useRef<Record<string, string>>({});
  const [gender, setGender] = useState<VoiceGender>("male"); // which made-to-order voice Brownie speaks in
  const liveRef = useRef<LiveVoice | null>(null); // made when the build turns it on; attached to the speaker only after a yes
  const neuralWanted = useRef(false); // this device can run it and the switch is on
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>(() => [{ id: 1, who: "brownie", text: copy(say("ui.hello")) }]);
  const [stage, setStage] = useState<Stage>({ k: "welcome" });
  const [showExamples, setShowExamples] = useState(false);
  const [prep, setPrep] = useState<{ done: number; total: number; ready: boolean } | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [learner, setLearner] = useState<LearnerState | null>(null);
  const [picHidden, setPicHidden] = useState(false);
  const [stagePick, setStagePick] = useState<{ mode: StageMode; key: string }>({ mode: "picture", key: "" }); // the learner's (or Brownie's) choice, for one picture
  const [askPic, setAskPic] = useState(false); // tap-to-ask on the picture
  const [pickedPart, setPickedPart] = useState<string | null>(null);
  const [showWords, setShowWords] = useState(false); // the steps and the profile appear only when asked for
  const [showLearner, setShowLearner] = useState(false);
  const [hindi, setHindiState] = useState(false);

  const screenRef = useRef<ScreenFn | null>(null);
  const typedRef = useRef(""); // the last typed message, in memory only; it goes nowhere unless the learner taps "Ask Brownie"
  const runnerRef = useRef<LessonRunner | null>(null);
  const learnerRef = useRef<LearnerState | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const quickRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const idRef = useRef(1);
  const epochRef = useRef(0); // bumps on every new conversation so a late answer cannot land in the wrong one
  const askRef = useRef(0);
  const lastLineRef = useRef<Say | null>(null);
  const stageRef = useRef<Stage>(stage);
  const sessionRef = useRef<Session | null>(null);
  const voiceRef = useRef(false);
  const micRef = useRef(false);
  const draftRef = useRef("");
  const sendTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listenerRef = useRef<MicEngine | null>(null);
  const localRef = useRef(false); // listening runs on the device instead of in the browser's service
  const [micLang, setMicLang] = useState<"en" | "hi">("en"); // what the microphone listens for; read after mount
  const recentSaid = useRef<string[]>([]); // Brownie's last sentences, to tell her own voice coming back from the learner
  const speechEndedAt = useRef(0); // when Brownie last stopped, so the mic does not open on the tail of her voice
  const drawBlock = useRef(false); // a drawing just failed: do not promise another one
  const talkRef = useRef(false); // the learner turned the mic on: it stays on (reopening after Brownie speaks) until they say or tap it off
  const spokenRef = useRef(""); // what has been heard since the last send, phrase by phrase
  const micStartedAt = useRef(0);
  const micHeardAt = useRef(0);
  const micFastFails = useRef(0);
  const hintsRef = useRef<ReadonlySet<string>>(new Set()); // the words on screen worth listening for
  const silentRef = useRef(0);
  const deniedRef = useRef(0); // how many times the browser refused the microphone this visit
  const reopenWaitRef = useRef(false);
  const lastProblemRef = useRef<ParsedProblem | null>(null); // the last problem the lesson was built from, for practice
  const practiceRef = useRef(0);
  const planRef = useRef<{ topic: TopicId; index: number; cls: string } | null>(null); // the learner's class flow, in memory only
  const queueRef = useRef<ParsedProblem[]>([]); // practice problems made ahead, in the background
  const alive = useRef(true);
  const reportSending = useRef(false);
  const submitRef = useRef<(text: string) => void>(() => undefined);
  const reopenRef = useRef<() => void>(() => undefined);
  const lastScrolled = useRef(1);
  const speaker = useMemo(() => new Speaker(typeof window === "undefined" ? undefined : window.speechSynthesis, currentLocale()), []);

  stageRef.current = stage;
  sessionRef.current = session;

  // Offer the natural voice once, after the conversation has started (never on the first hello).
  useEffect(() => {
    if (!neuralWanted.current || neuralOffer || msgs.length < 3 || !voiceReady) return;
    if (liveRef.current && readChoice(LIVE_VOICE_KEY) !== false) return; // the made-to-order voice is on or still being asked: one voice question at a time
    if (readChoice(NEURAL_KEY) === null && deps.neural && !deps.neural.ready && deps.neural.state === "idle") setNeuralOffer(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msgs.length, voiceReady]);

  // time in view, counted in half-minutes; the nudge fires from nudgeRef when Brownie is free
  useEffect(() => {
    let active = 0;
    let last: number | null = null;
    const id = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      active += BREAK_TICK_MS;
      if (shouldNudge(active, last) && nudgeRef.current()) last = active;
    }, BREAK_TICK_MS);
    return () => clearInterval(id);
  }, []);

  useEffect(() => () => setHindi(false), []); // the language is the learner's, not the page's: nothing leaks past this screen

  useEffect(() => {
    alive.current = true;
    if (jarvisHindiEnabled() && readHindi(window.localStorage)) {
      setHindi(true);
      setHindiState(true);
    }
    setOn(readFlag(TUTOR_ON_KEY, true));
    setConverseYes(readChoice(CONVERSE_KEY) === true);
    setMicLang(readChoice(MIC_LANG_KEY) === true ? "hi" : currentLocale() === "hi" && readChoice(MIC_LANG_KEY) === null ? "hi" : "en");
    speaker.allowBrowserVoice(process.env.NEXT_PUBLIC_BROWSER_VOICE === "1");
    const wantsSlow = readFlag(PACE_KEY, false);
    setSlow(wantsSlow);
    speaker.setRate(wantsSlow ? SLOW_RATE : 1); // a learner who asked for slower still gets it next time
    const canSpeak = jarvisVoiceEnabled() && speaker.available;
    setVoiceReady(canSpeak);
    setStreamOk(streamingOk());
    if (canSpeak && readFlag(VOICE_KEY, true)) {
      // Voice replies start on by themselves; only the learner saying "turn off the voice" switches them off.
      voiceRef.current = true;
      setVoice(true);
      speaker.set(true);
    }
    // Listening: the browser's own service where it exists, else (or when it fails) a small model on the device.
    const localOk = !!deps.local && localAsrCapable();
    const canListen = jarvisListenEnabled() && (listenSupported() || localOk);
    localRef.current = localOk && (!listenSupported() || readChoice(LOCAL_LISTEN_KEY) === true);
    micRef.current = canListen;
    setMicReady(canListen);
    speaker.subscribe({
      onSpeaking: (v) => {
        setSpeaking(v);
        if (v) setHoldThinking(false);
        else revealAll(); // the voice stopped (finished, or the learner stopped it): nothing stays hidden
      },
      onIdle: () => {
        speechEndedAt.current = Date.now();
        markHeard(); // a line that ended on its own was heard to the end
        reopenRef.current();
      },
    });
    // Recorded lines: the authored sentences are spoken from small audio files, the same warm voice on every device.
    if (deps.clips && canSpeak) {
      speaker.useClips(deps.clips);
      void deps.clips.load();
    }
    // Made-to-order voice for lines with no recording: only when the build turns it on and gives a monthly budget (off by default).
    const liveOn = process.env.NEXT_PUBLIC_LIVE_VOICE === "1";
    const liveBudget = Number(process.env.NEXT_PUBLIC_LIVE_VOICE_MONTHLY_CHARS);
    if (liveOn && liveBudget > 0 && canSpeak) {
      const store = { get: (k: string) => { try { return window.localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { window.localStorage.setItem(k, v); } catch { /* storage blocked: the budget then lasts one visit */ } } };
      // every request carries the learner's acceptance of the notice; the server refuses without it
      const send = async (path: string, init: RequestInit) => {
        // a visitor with no session (or a stale one) gets a fresh guest one the first time the voice is used (after the yes)
        return guestFetch(path, { ...init, headers: { ...(init.headers as Record<string, string>), "x-voice-notice": "1" } });
      };
      liveRef.current = new LiveVoice(httpFetchAudio(send), { monthlyChars: liveBudget, store });
      const chosen = readChoice(LIVE_VOICE_KEY);
      const g = readGender();
      if (g) liveRef.current.setVoice(g);
      setGender(g ?? "male");
      startVoiceDebug({ canSpeak, voiceFlag: readFlag(VOICE_KEY, true), liveChoice: String(chosen), liveBudget, converseChoice: String(readChoice(CONVERSE_KEY)) });
      if (chosen === true) speaker.useLive(liveRef.current);
      else if (chosen === null) {
        speaker.holdSpeech(true); // the welcome waits for the answer, so it is said in the voice they pick
        setLiveOffer(true);
      }
    }
    // The natural voice: only offered where it is likely to run well. A learner who said yes before gets it loaded quietly.
    const nv = deps.neural;
    if (nv && canSpeak && jarvisNeuralVoiceEnabled() && neuralCapable()) {
      neuralWanted.current = true;
      speaker.useNeural(nv);
      const choice = readChoice(NEURAL_KEY);
      if (choice === true) void loadNatural(false);
    }
    const l = deps.learner.load();
    learnerRef.current = l;
    setLearner(l);
    return () => {
      alive.current = false;
      runnerRef.current?.dispose();
      listenerRef.current?.abort();
      if (sendTimer.current) clearTimeout(sendTimer.current);
      speaker.subscribe({});
      speaker.stop();
    };
  }, [deps, speaker]);

  /** Downloads and starts the natural voice. `announce` is true when the learner just asked for it (so the result is said aloud). */
  async function loadNatural(announce: boolean) {
    const nv = deps.neural;
    if (!nv) return;
    nv.subscribe((state: NeuralState, pct: number) => {
      if (!alive.current) return;
      setNeuralPct(state === "loading" ? pct : null);
    });
    const ok = await nv.start();
    if (!alive.current) return;
    nv.subscribe(null);
    setNeuralPct(null);
    if (ok) {
      if (announce) tell(say("ui.neural.ready")); // said in the new voice
      return;
    }
    if (announce) tell(say(nv.state === "slow" ? "ui.neural.slow" : "ui.neural.failed"));
  }

  const scopeRef = useRef<ScopeFn | undefined | null>(null);
  const scopeOf = useCallback(async (): Promise<ScopeFn | undefined> => {
    if (scopeRef.current === null) scopeRef.current = (await deps.loadScope?.()) ?? undefined;
    return scopeRef.current;
  }, [deps]);
  const screen = useCallback(async (): Promise<ScreenFn> => {
    if (!screenRef.current) screenRef.current = await deps.loadScreen();
    return screenRef.current;
  }, [deps]);

  // ---- the warm start: Brownie greets by voice, says how to use it, and the learner can skip ----
  const introRef = useRef<"idle" | "running" | "done">("idle");
  const [introDone, setIntroDone] = useState(!deps.intro);
  const [introTap, setIntroTap] = useState(false); // the browser blocked the first voice: ask for one tap
  const introTimers = useRef<Array<ReturnType<typeof setInterval> | ReturnType<typeof setTimeout>>>([]);
  function finishIntro() {
    introRef.current = "done";
    introTimers.current.forEach((t) => {
      clearTimeout(t as ReturnType<typeof setTimeout>);
      clearInterval(t as ReturnType<typeof setInterval>);
    });
    introTimers.current = [];
    setIntroTap(false);
    setIntroDone(true);
  }
  /** Calls `then` once Brownie has stopped talking (or after `capMs`). */
  function whenQuiet(then: () => void, capMs = 25_000) {
    const t0 = Date.now();
    const id = setInterval(() => {
      if (introRef.current !== "running") return clearInterval(id);
      if (!speaker.speaking || Date.now() - t0 > capMs) {
        clearInterval(id);
        then();
      }
    }, 200);
    introTimers.current.push(id);
  }
  function runIntro() {
    if (introRef.current !== "idle") return;
    introRef.current = "running";
    setIntroTap(false);
    flash("happy");
    speakLine(copy(say("ui.hello")));
    introTimers.current.push(
      setTimeout(
        () =>
          whenQuiet(() => {
            if (introRef.current !== "running") return;
            addToHello(say("ui.intro.how"));
            introTimers.current.push(setTimeout(() => whenQuiet(finishIntro), 500));
          }),
        700,
      ),
    );
  }
  /** Skip: stop talking, show the how-to line as text, and go straight to the cards. */
  function skipIntro() {
    speaker.stop();
    if (introRef.current !== "done") {
      setMsgs((cur) => (cur.some((m) => m.text.includes(copy(say("ui.intro.how")))) ? cur : cur.map((m, i) => (i === 0 ? { ...m, text: `${m.text} ${copy(say("ui.intro.how"))}` } : m))));
      finishIntro();
    }
  }
  useEffect(() => {
    if (!deps.intro || stage.k !== "welcome" || msgs.length !== 1) return;
    const active = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive;
    const onGesture = () => {
      document.removeEventListener("pointerdown", onGesture);
      document.removeEventListener("keydown", onGesture);
      if (introRef.current === "idle") runIntro();
    };
    let hintTimer: ReturnType<typeof setTimeout> | null = null;
    if (active || !speaker.enabled) runIntro();
    else {
      // browsers only let a page speak after the person has touched it: wait for the first tap, and say so
      setIntroTap(true);
      document.addEventListener("pointerdown", onGesture);
      document.addEventListener("keydown", onGesture);
      hintTimer = setTimeout(() => {
        // nobody tapped: show the how-to as text so the screen is not stuck
        if (introRef.current === "idle") skipIntro();
      }, 9000);
    }
    return () => {
      document.removeEventListener("pointerdown", onGesture);
      document.removeEventListener("keydown", onGesture);
      if (hintTimer) clearTimeout(hintTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // a learner who types or taps something before the intro ends takes over
  useEffect(() => {
    if (introRef.current === "running" && (stage.k !== "welcome" || msgs.some((m) => m.who === "you"))) finishIntro();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage.k, msgs.length]);

  // ---- the face: moods from what happens in a lesson, and sleepy after a long quiet ----
  const lastMistakes = useRef(0);
  /* eslint-disable react-hooks/exhaustive-deps */
  useEffect(() => {
    if (session?.phase === "done") flash("proud");
  }, [session?.phase]);
  useEffect(() => {
    const n = session?.mistakes.length ?? 0;
    if (n > lastMistakes.current) flash("oops");
    lastMistakes.current = n;
  }, [session?.mistakes.length]);
  useEffect(() => {
    if (session?.wrongOnPredict) flash("curious");
  }, [session?.wrongOnPredict]);
  useEffect(() => {
    setIdle(false);
    const t = setTimeout(() => setIdle(true), SLEEPY_AFTER_MS);
    return () => clearTimeout(t);
  }, [msgs.length, listening, speaking, stage.k]);
  useEffect(
    () => () => {
      if (moodTimer.current) clearTimeout(moodTimer.current);
    },
    [],
  );
  /* eslint-enable react-hooks/exhaustive-deps */

  // ---- the thread ----
  function push(m: Omit<Msg, "id">) {
    const id = ++idRef.current;
    setMsgs((cur) => [...cur, { ...m, id }]);
  }
  /** Speaks a line when voice replies are on. A line that arrives while the mic is open closes the mic first, so Brownie never hears itself. */
  function speakLine(text: string, lines?: { lines: string[]; onLine: (i: number) => void }) {
    if (!speaker.enabled) return;
    if (hindiOn()) return; // no Hindi voice yet: silent in Hindi, never English sounds over Hindi words
    recentSaid.current = [...recentSaid.current, text].slice(-6); // what her voice may bring back into the mic
    if (listenerRef.current?.active) {
      listenerRef.current.abort();
      setListening(false);
      reopenWaitRef.current = talkRef.current;
    }
    // The learner said no to the made-to-order voice (or never saw the question) and nothing else can speak this line: ask once, plainly, instead of staying silent.
    if (liveRef.current && !silentAsked.current && readChoice(LIVE_VOICE_KEY) === false && !speaker.willSpeak(text)) {
      silentAsked.current = true;
      vlog("voice-silent", "a line had no voice to be heard in: asking again");
      silentLine.current = text;
      setLiveOffer(true);
    }
    if (lines) speaker.sayLines(lines.lines, lines.onLine);
    else speaker.say(text);
  }
  /** One of Brownie's lines: it joins the thread and is spoken if voice replies are on. */
  function tell(content: Say | string, extra: Partial<Omit<Msg, "id" | "who" | "text">> = {}, lines?: { lines: string[]; onLine: (i: number) => void }) {
    const text = typeof content === "string" ? content : copy(content);
    push({ who: "brownie", text, ...extra });
    speakLine(text, lines);
    if (voiceRef.current && voiceReady) {
      setHoldThinking(true);
      if (holdTimer.current) clearTimeout(holdTimer.current);
      holdTimer.current = setTimeout(() => setHoldThinking(false), 1800); // never longer than this, if no voice comes
    }
  }
  /** A distress or paused reply says "call one of the helplines below": the lines the server sent are shown with it, at once, like the on-device safety reply. */
  function helpExtra(helplines?: Helpline[]): Partial<Omit<Msg, "id" | "who" | "text">> {
    return helplines?.length ? { helplines, instant: true } : {};
  }
  /** The how-to line joins the hello in the same card, so the start is one message and not two. */
  function addToHello(content: Say) {
    const text = copy(content);
    setMsgs((cur) => cur.map((m, i) => (i === 0 && !m.text.includes(text) ? { ...m, text: `${m.text} ${text}` } : m)));
    speakLine(text);
  }
  function echo(label: string) {
    push({ who: "echo", text: copy(say("ui.echo", { choice: label })) });
  }

  // Lesson lines come from the session; each new one is a new message (spoken by the runner's own speak effects).
  const epochAtRender = epochRef.current;
  useEffect(() => {
    const line = session?.line ?? null;
    if (epochAtRender !== epochRef.current) return; // a new conversation started after this render: this line belongs to the old one
    if (!line || line === lastLineRef.current) return;
    lastLineRef.current = line;
    const text = copy(line);
    setMsgs((cur) => {
      const last = cur[cur.length - 1];
      if (last && last.who === "brownie" && last.text === text) return cur;
      return [...cur, { id: ++idRef.current, who: "brownie", text, ...(session && isAskingPhase(session.phase) ? { instant: true } : {}) }]; // a question is shown whole, not word by word
    });
    if (calibLine.current) {
      const extra = calibLine.current;
      calibLine.current = null;
      tell(extra); // after Brownie's reply to the answer, not before it
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // When a check with new numbers ends, say plainly whether it stuck: only then is the explanation over.
  const checkedRef = useRef<Session | null>(null);
  useEffect(() => {
    if (!session || session.phase !== "done" || checkedRef.current === session) return;
    checkedRef.current = session;
    if (practiceRef.current === 0 || epochAtRender !== epochRef.current) return;
    if (session.understood) tell(say("ui.check.passed"));
    else tell(say(practiceRef.current >= MAX_CHECKS ? "ui.check.revisit" : "ui.check.again"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  useImproveSend(session, deps.improve);

  // ---- the lesson ----
  function endLesson() {
    runnerRef.current?.dispose();
    runnerRef.current = null;
    setLesson(null);
    setSession(null);
  }
  /** Stops the lesson's narration but leaves its picture open, for a question Brownie answers about what is on screen. */
  /** Everything that was being spoken was heard to the end (it finished on its own, nobody interrupted). */
  function markHeard() {
    setMsgs((cur) => (cur.some((m) => m.lines && (m.heard ?? 0) < m.lines.length) ? cur.map((m) => (m.lines && (m.heard ?? 0) < m.lines.length ? { ...m, heard: m.lines.length } : m)) : cur));
  }

  /** Show every sentence of every reply that was being revealed in step with the voice. */
  function revealAll() {
    setMsgs((cur) => (cur.some((m) => m.lines && (m.reveal ?? 0) < m.lines.length) ? cur.map((m) => (m.lines && (m.reveal ?? 0) < m.lines.length ? { ...m, reveal: m.lines.length } : m)) : cur));
  }

  function pauseLesson() {
    runnerRef.current?.dispose();
    runnerRef.current = null;
    speaker.stop(); // the old narration must not play over, or after, the answer
  }

  function reset() {
    epochRef.current++;
    askRef.current++;
    endLesson();
    speaker.stop();
    const keepMic = talkRef.current; // a new chat is not the learner turning the mic off
    listenerRef.current?.abort();
    listenerRef.current = null;
    reopenWaitRef.current = false;
    spokenRef.current = "";
    cancelSend();
    typedRef.current = "";
    lastLineRef.current = null;
    draftRef.current = "";
    setDraft("");
    setListening(false);
    if (keepMic) setTimeout(() => reopenRef.current(), 400);
    setMicNotice(false);
    setError(null);
    setPicHidden(false);
    setAskPic(false);
    setPickedPart(null);
    lastProblemRef.current = null;
    practiceRef.current = 0;
    setShowWords(false);
    setShowLearner(false);
    setStage({ k: "welcome" });
    setShowExamples(false);
    setPrep(null);
    planRef.current = null;
    queueRef.current = [];
    setMsgs([{ id: ++idRef.current, who: "brownie", text: copy(say("ui.hello")) }]);
    lastScrolled.current = 1;
  }

  function startLesson(problem: ParsedProblem) {
    let built: Lesson;
    try {
      built = deps.buildLesson(problem);
    } catch {
      setStage({ k: "idle" });
      tell(say("ui.error.lesson"));
      return;
    }
    runnerRef.current?.dispose();
    sureUsed.current = false;
    calib.current = null;
    calibLine.current = null;
    setSure(null);
    lastProblemRef.current = problem;
    setAskPic(false);
    setPickedPart(null);
    // A note kept on this device (never sent) can open a concave-mirror lesson on the idea the learner held last time; off unless both flags are on.
    let seed: string | null = null;
    try {
      seed = seedFor(built, readNotes(window.localStorage), new Date());
    } catch {
      /* storage blocked: no seed */
    }
    const runner = new LessonRunner({
      lesson: built,
      start: (l) => deps.startSession(l, seed ?? undefined),
      step: deps.step,
      diagnose: deps.diagnose,
      onChange: setSession,
      io: {
        speak: (t) => speakLine(t),
        // A beat lasts at least its own time, and never ends while Brownie is still saying it (a long sentence is not cut off by the next one).
        setTimer: (fn, ms) => {
          const state = { id: undefined as ReturnType<typeof setTimeout> | undefined, off: false };
          const started = performance.now();
          const check = () => {
            if (state.off) return;
            const waited = performance.now() - started;
            if (waited >= ms && (!speaker.speaking || waited > BEAT_SPEECH_CAP_MS)) {
              state.off = true;
              fn();
              return;
            }
            state.id = setTimeout(check, 120);
          };
          state.id = setTimeout(check, ms);
          return state;
        },
        clearTimer: (h) => {
          const state = h as { id?: ReturnType<typeof setTimeout>; off: boolean };
          state.off = true;
          if (state.id) clearTimeout(state.id);
        },
        learn: (effect) => {
          if (calib.current && calib.current.correct === undefined) calib.current.correct = effect.diagnosis.correct;
          const next = deps.learner.apply(learnerRef.current ?? deps.learner.load(), effect);
          learnerRef.current = next;
          deps.learner.save(next);
          setLearner(next);
        },
      },
    });
    runnerRef.current = runner;
    lastLineRef.current = null;
    setLesson(built);
    setSession(runner.session);
    setError(null);
    setStage({ k: "lesson" });
  }

  function afterProblem(problem: ParsedProblem) {
    setError(null);
    if (problem.missing.length) {
      setStage({ k: "missing", problem });
      tell(problem.missing[0].label);
    } else {
      setStage({ k: "confirm", problem });
      tell(deps.readBack(problem), { notes: problem.notes.length ? problem.notes : undefined });
    }
  }

  const helpRun = useRef(0);

  async function route(text: string, prefer?: string) {
    const epoch = epochRef.current;
    const before = stageRef.current;
    const midLesson = before.k === "lesson" && !!sessionRef.current && sessionRef.current.phase !== "done";
    setStage({ k: "busy" });
    try {
      const checker = await screen();
      const r = await deps.route(text, { screen: checker, prefer, scope: await scopeOf() });
      // Only a category leaves the device, never the words: an adult can then hear about it (not for abuse).
      if (r.kind === "safety" && r.reason === "distress") deps.signalDistress?.(checker.isAbuse?.(text) ? "abuse" : "other");
      if (epoch !== epochRef.current || !alive.current) return;
      // The help ladder: each repeat of "I don't get it" gets a smaller next step; any other route starts it over.
      if (r.kind === "unsure" && r.reason === "help_seeking") {
        helpRun.current += 1;
        if (helpRun.current >= 2) r.say = say(helpRun.current === 2 ? "core.route.help2" : "core.route.help3");
      } else helpRun.current = 0;
      const talk = canConverse && readChoice(CONVERSE_KEY) !== false && (r.kind === "concept" || (r.kind === "unsure" && r.reason === "no_family" && !findGap(text)));
      // The answer lane (ADR 0006): what the device cannot answer goes to Brownie's AI at once, with no tap, for a learner who signed up.
      // Safety, help phrases, small talk and every problem a family can solve stay on the device.
      const answerLane = canAnswer && !talk && (r.kind === "concept" || (r.kind === "unsure" && (r.reason === "no_family" || r.reason === "equation_alone" || r.reason === "off_syllabus")));
      // A question Brownie cannot place ("what is the capital of France") in the middle of a lesson does not throw the lesson away:
      // she says so and the lesson, its picture and its choices stay where they were.
      // An idea question is kept too when there is nothing else to offer for it here (no live answers, no "ask Brownie's AI" button).
      const keepIdea = midLesson && !talk && !answerLane && r.kind === "concept" && !canAsk && !findGap(text);
      const keepLesson = keepIdea || (midLesson && !talk && !answerLane && r.kind === "unsure");
      if (keepLesson) speaker.stop();
      else if (talk || answerLane) pauseLesson();
      else {
        speaker.stop();
        endLesson();
        practiceRef.current = 0;
      }
      if (keepIdea) {
        setStage(before);
        tell(say("ui.concept.unavailable"));
        tell(say("ui.lesson.kept"));
        return;
      }
      if (r.kind === "solve" && r.problem) afterProblem(r.problem);
      else if (r.kind === "ambiguous" && r.choices?.length) {
        setStage({ k: "choose", choices: r.choices });
        tell(say("ui.choose.prompt"));
      } else if (answerLane) void answerNow(text);
      else if (r.kind === "concept") conversation(text);
      else if (r.kind === "unsure" && r.reason === "no_family" && findGap(text)) showGap(findGap(text)!);
      else if (r.kind === "unsure" && r.reason === "no_family" && canConverse) conversation(text);
      else {
        setStage(keepLesson ? before : { k: "idle" });
        const lines = r.kind === "safety" && r.helplineShown ? (await screen()).helplines : undefined;
        tell(r.say ?? say("ui.error.generic"), {
          ...(lines?.length ? { helplines: lines } : {}),
          ...(r.kind === "safety" ? { instant: true } : {}),
        });
        if (keepLesson) tell(say("ui.lesson.kept"));
      }
    } catch {
      if (epoch !== epochRef.current || !alive.current) return;
      setStage({ k: "idle" });
      tell(say("ui.error.generic")); // never echoes the typed text
    }
  }

  // ---- the warm start: subject, topic, then "a problem I am stuck on" or "my class flow" ----
  const topicName = (id: string) => copy(say(`ui.topic.${id}`));

  function pickSubject(id: SubjectId) {
    const sub = subjectById(id);
    if (!sub) return;
    const label = copy(say(`ui.subject.${id}`));
    if (!sub.ready) {
      tell(say("ui.subject.soon", { subject: label })); // honest: no lessons yet; the stage stays so the learner can pick another
      return;
    }
    setStage({ k: "topic", subject: id });
    tell(say("ui.topic.ask", { subject: label }));
  }

  /** An explainer: an authored picture that builds as Brownie speaks. The note says honestly how far it has been checked. */
  function startScene(sceneId: string) {
    const scene = sceneById(sceneId);
    if (!scene) return;
    planRef.current = null;
    practiceRef.current = 0;
    flash("surprised");
    tell(say("ui.scene.intro"), { note: copy(say(PROVENANCE_NOTE[scene.provenance])) });
    startLesson(sceneProblem(sceneId));
  }

  function pickTopic(id: TopicId) {
    const t = topicById(id);
    if (!t) return;
    if (t.scene) return startScene(t.scene);
    planRef.current = { topic: id, index: 0, cls: "" };
    setStage({ k: "focus", topic: id });
    tell(say("ui.focus.ask", { topic: topicName(id) }));
    void startPrep(t);
  }

  function chooseProblemHelp() {
    setStage({ k: "idle" });
    setShowExamples(true);
    tell(say("ui.focus.problem.reply"));
  }

  /** While the learner talks, practice problems for the topic are made in the background, checked by the same code as any lesson. */
  async function startPrep(t: Topic) {
    const epoch = epochRef.current;
    queueRef.current = [];
    if (!deps.practice) return;
    const total = t.plan.length * 2;
    let done = 0;
    setPrep({ done, total, ready: false });
    try {
      const sc = await screen();
      for (const step of t.plan) {
        const r = await deps.route(copy(say(step.seedKey)), { screen: sc });
        if (epoch !== epochRef.current || !alive.current) return;
        for (let k = 0; k < 2; k++) {
          if (r.kind === "solve" && r.problem && !r.problem.missing.length) {
            const v = deps.practice(r.problem, k);
            if (v) queueRef.current.push(v);
          }
          done++;
          setPrep({ done, total, ready: false });
          await new Promise((res) => setTimeout(res, 60)); // let the screen breathe between items
          if (epoch !== epochRef.current || !alive.current) return;
        }
      }
    } catch {
      /* the set is a bonus: lessons still work without it */
    }
    if (epoch !== epochRef.current || !alive.current) return;
    const n = queueRef.current.length;
    setPrep(n ? { done: n, total: n, ready: true } : null);
  }

  async function beginPlanStep(topic: TopicId, index: number) {
    const t = topicById(topic);
    const step = t?.plan[index];
    if (!t || !step) {
      setStage({ k: "idle" });
      tell(say("ui.plan.done", { topic: topicName(topic) }));
      return;
    }
    const epoch = epochRef.current;
    setStage({ k: "busy" });
    try {
      const r = await deps.route(copy(say(step.seedKey)), { screen: await screen() });
      if (epoch !== epochRef.current || !alive.current) return;
      if (r.kind === "solve" && r.problem && !r.problem.missing.length) {
        planRef.current = { topic, index, cls: planRef.current?.cls ?? "" };
        practiceRef.current = 0;
        tell(say("ui.plan.start", { step: copy(say(`ui.plan.step.${step.id}`)) }));
        startLesson(r.problem);
        return;
      }
    } catch {
      if (epoch !== epochRef.current || !alive.current) return;
    }
    setStage({ k: "idle" });
    tell(say("ui.plan.failed", { topic: topicName(topic) }));
  }

  function startPlan(topic: TopicId, cls: string) {
    const t = topicById(topic);
    if (!t) return;
    planRef.current = { topic, index: 0, cls };
    const steps = t.plan.map((s) => copy(say(`ui.plan.step.${s.id}`))).join(", ");
    tell(say("ui.plan.intro", { topic: topicName(topic), steps }));
    void beginPlanStep(topic, 0);
  }

  // ---- idea questions: one explicit tap sends the question to Brownie's AI ----
  const canAsk = !!deps.ask && jarvisModelEnabled();

  /** A question about a topic that is on the list but not drawn yet. Matched on the device; nothing is sent. No guessed picture is offered. */
  function showGap(gap: Gap) {
    setStage({ k: "gap", gap, sent: false });
    tell(say("ui.gap.notice", { topic: gap.name }), { note: [copy(say("ui.gap.note")), ...(canAsk ? [copy(say("ui.concept.notice"))] : [])].join(" ") });
  }

  /** "Tell the team": only the id of the topic leaves the device, and only after this tap. */
  async function tellTeam(gap: Gap) {
    if (!deps.requestTopic || !KNOWN_TOPIC_IDS.has(gap.topicId)) return;
    let ok = false;
    try {
      ok = await deps.requestTopic(gap.topicId);
    } catch {
      ok = false;
    }
    if (!alive.current) return;
    if (ok) setStage({ k: "gap", gap, sent: true });
    tell(say(ok ? "ui.gap.sent" : "ui.gap.failed"));
  }

  // ---- the answer lane: ask before telling ----
  const canAnswer = !!deps.answer && jarvisModelEnabled();

  /** Send what the device could not answer to Brownie's AI. No tap and no notice: signing up was the consent, and a guest is told to
   *  sign up and nothing is posted. The first thing shown is one guiding question; the checked answer waits behind a tap. */
  async function answerNow(text: string) {
    if (!deps.answer) return;
    const epoch = epochRef.current;
    const mine = ++askRef.current;
    setStage({ k: "asking" });
    let result: AnswerResult;
    try {
      result = await deps.answer(text);
    } catch {
      result = { ok: false, reason: "error" };
    }
    if (epoch !== epochRef.current || mine !== askRef.current || !alive.current) return;
    if (result.ok) {
      setStage({ k: "nudged", data: result.data });
      tell(result.data.nudge || say("ui.answer.nonudge"));
      return;
    }
    if (result.reason === "error") {
      setStage({ k: "answer_failed", text });
      return tell(say("ui.ask.error"));
    }
    setStage({ k: "idle" });
    if (result.reason === "disabled") return tell(say("ui.ask.disabled"));
    if (result.reason === "signup" || result.reason === "agreement") {
      setStage({ k: "answer_blocked", reason: result.reason });
      return tell(say(result.reason === "signup" ? "ui.answer.signup" : "ui.answer.agreement"));
    }
    if (result.reason === "limit") return tell(result.message ?? say("ui.answer.limit"));
    tell(result.message ?? say(result.reason === "scope" ? "ui.answer.scope" : "ui.ask.error"), helpExtra(result.helplines));
  }

  /** "Show the answer": the checked answer, then the steps, then one question to try. Voice speaks the answer only. */
  function revealAnswer(data: AnswerData) {
    setStage({ k: "revealed", data });
    if (data.answer) tell(data.answer); // a trimmed answer (a working sentence was removed) still shows
    else tell(say("ui.answer.unchecked"));
    for (const step of data.steps) {
      push({ who: "brownie", text: step.say });
      if (step.setup) push({ who: "brownie", text: copy(say("ui.answer.setup", { text: step.setup })) }); // the sum as our code ran it
    }
    if (data.checkQuestion && data.answer) push({ who: "brownie", text: data.checkQuestion });
  }

  // ---- live conversation: any words, understood against what is on screen ----
  const canConverse = !!deps.converse && jarvisConverseEnabled();

  /** The buttons Brownie may press for the learner. Not the ones that send something out of the device or ask the AI: those stay an explicit tap. */
  function pressable(): BarAction[] {
    return actions.filter((a) => !PRESS_DENY.has(a.id));
  }

  /** What the learner can see, built from the page's own lists (never from typed text). */
  function screenCtx(): ScreenCtx {
    return {
      picture: sceneObj ? { id: sceneObj.id, label: copy(sceneObj.title) } : null,
      parts: scene3d ? scene3d.parts.map((p) => ({ id: p.id, label: copy(p.label) })) : [],
      tapped: pickedPart,
      stage: showStage ? stageMode : "none",
      step: null,
      knownScenes: SCENES.map((s) => ({ id: s.id, label: copy(s.title) })),
      buttons: pressable().map((a) => ({ id: a.id, label: copy(a.label) })),
      stages: [...(hasVis ? (['picture'] as const) : []), 'board' as const, ...(videoSrc ? (['video'] as const) : [])], // the board can always be opened (blank, to draw on)
      canDraw: jarvisModelEnabled() && !!deps.draw && !drawOff.current && !drawBlock.current, // needs the model switch and a draw function, and the server must not have said it is off
      spinning: scene3d ? view.spin : null,
      labels: scene3d ? view.labels : null,
      zoom: scene3d ? view.zoom : null,
    };
  }

  /** An idea question or anything the device cannot read: ask first (once), then talk. A "no" keeps the older tap-to-ask flow. */
  function conversation(text: string) {
    const choice = readChoice(CONVERSE_KEY);
    if (!canConverse || choice === false) return offerAsk();
    if (choice === null) {
      setStage({ k: "idle" });
      setConverseAsk(text);
      return;
    }
    void converseNow(text);
  }

  async function converseNow(text: string) {
    if (!deps.converse) return offerAsk();
    const epoch = epochRef.current;
    const mine = ++askRef.current;
    setStage({ k: "asking" });
    pressRef.current = pressable(); // the buttons the learner could see when they asked
    const askedAt = Date.now();
    const history = msgs
      .filter((m) => m.who !== "echo")
      .map((m) => ({ role: m.who === "you" ? ("user" as const) : ("assistant" as const), content: m.who === "you" ? m.text : historyText(m) }))
      .slice(-9);
    if (history.length && history[history.length - 1].role === "user" && history[history.length - 1].content === text) history.pop();
    // While the answer is worked out, Brownie makes a small human sound ("hmm, let me think") instead of leaving a silence, unless the answer is already here.
    let filler: ReturnType<typeof setTimeout> | null = !wantsFiller(text) ? null : setTimeout(() => {
      filler = null;
      const f = pickFiller(currentLocale(), text, lastFiller.current);
      lastFiller.current = f.index;
      speakLine(f.text);
    }, FILLER_DELAY_MS);
    let result: ConverseResult;
    try {
      result = await deps.converse(text, screenCtx(), history);
    } catch {
      result = { ok: false, reason: "error" };
    }
    if (filler) clearTimeout(filler);
    vlog("latency", `model answered ${Date.now() - askedAt}ms after the question was asked`);
    if (epoch !== epochRef.current || mine !== askRef.current || !alive.current) return;
    if (result.ok) return runTurn(result);
    if (result.reason === "disabled") return offerAsk();
    setStage({ k: "idle" });
    if (result.reason === "said") return tell(result.message, helpExtra(result.helplines));
    const key = result.reason === "consent" ? "ui.ask.consent" : result.reason === "limit" ? "ui.ask.limit" : result.reason === "declined" ? "ui.draw.declined" : "ui.ask.error";
    tell(say(key));
  }

  /** Brownie's turn: the actions that point at the picture run first, so it is already showing when the voice starts. */
  function runTurn(turn: Extract<ConverseResult, { ok: true }>) {
    let options: string[] | null = null;
    let openId: string | null = null;
    let drawTopic: string | null = null;
    const ops: ControlOp[] = [];
    const presses: string[] = [];
    const pointers: { at: number; run: () => void }[] = []; // pointing that waits for a later sentence
    for (const a of turn.actions) {
      if (a.t === "focus_part" && scene3d?.parts.some((p) => p.id === a.id)) {
        setPicHidden(false);
        setStageMode("picture");
        const id = a.id;
        const point = () => {
          if (!alive.current) return;
          setPickedPart(id);
          setPointAt({ id, n: ++pointN.current });
        };
        if (a.at === undefined || a.at === 0) point(); // the part is named in the first sentence: the pointer is already there
        else pointers.push({ at: a.at, run: point });
      } else if (a.t === "stage") {
        runCommand(a.mode === "picture" ? { t: "picture", show: true } : { t: "stage", mode: a.mode }, true);
      } else if (a.t === "open_scene" && sceneById(a.id)) openId = a.id;
      else if (a.t === "ask_back") options = a.options;
      else if (a.t === "do") ops.push(a.op);
      else if (a.t === "press") presses.push(a.id);
      else if (a.t === "draw" && jarvisModelEnabled() && deps.draw) drawTopic = a.topic;
    }
    for (const op of ops) runCommand(opToCommand(op), true); // she does it as part of her answer, so no extra confirmation line
    // With a voice, the sentences appear as each is reached, so the words on screen and the voice stay together.
    const synced = speaker.enabled && turn.say.length > 1;
    const mine = idRef.current + 1; // the id this reply is about to get
    tell(
      turn.say.join(" "),
      { note: jarvisDemoEnabled() ? `${turn.label} ${copy(say("ui.demo.note"))}` : turn.label, ...(synced ? { lines: turn.say, reveal: 1, heard: 0 } : {}) },
      synced || pointers.length
        ? {
            lines: turn.say,
            onLine: (i) => {
              if (i === 0) vlog("latency", `first line heard ${Date.now() - submitAt.current}ms after the learner's message was sent`);
              if (synced) setMsgs((cur) => cur.map((m) => (m.id === mine && m.lines ? { ...m, reveal: Math.max(m.reveal ?? 0, i + 1), heard: Math.max(m.heard ?? 0, i + 1) } : m)));
              pointers.filter((p) => p.at === i).forEach((p) => p.run());
            },
          }
        : undefined,
    );
    if (synced) setTimeout(revealAll, Math.max(8000, (turn.say.join(" ").split(/\s+/).length / 2) * 1000 + 6000)); // a safety net: nothing stays hidden if the voice never reports

    for (const id of presses) pressRef.current.find((b) => b.id === id)?.onPick();
    if (openId) return startScene(openId);
    if (drawTopic) return void drawNow(drawTopic); // the learner asked for a drawing in words (or said yes to her offer): draw it now. It is still labelled as model-written
    // unless a pressed button or a new chat has already moved the screen on
    setStage((cur) => (cur.k === "asking" ? (options ? { k: "converse", options } : { k: "answered" }) : cur));
  }

  function offerAsk() {
    const gap = findGap(typedRef.current);
    if (gap) return showGap(gap);
    if (canAsk) {
      setStage({ k: "concept", retry: false });
      tell(say("ui.concept.offer"), { note: copy(say("ui.concept.notice")) });
    } else {
      setStage({ k: "idle" });
      tell(say("ui.concept.unavailable"));
    }
  }

  /** "Draw it for me": one tap sends the question; the reply is checked on the device and drawn, labelled as model-written. */
  async function drawNow(topic?: string) {
    if (!deps.draw) return;
    drawBlock.current = false; // trying again: the model may offer to draw once more
    const epoch = epochRef.current;
    const mine = ++askRef.current;
    setStage({ k: "asking" });
    let result: DrawResult;
    try {
      result = await deps.draw(topic ?? typedRef.current);
    } catch {
      result = { ok: false, reason: "error" };
    }
    if (epoch !== epochRef.current || mine !== askRef.current || !alive.current) return;
    if (result.ok) {
      const scene = sceneById(result.sceneId);
      if (!scene) {
        setStage({ k: "concept", retry: true });
        return tell(say("ui.draw.error"));
      }
      planRef.current = null;
      practiceRef.current = 0;
      tell(say("ui.draw.intro"), { note: [copy(say(PROVENANCE_NOTE[scene.provenance])), ...(jarvisDemoEnabled() ? [copy(say("ui.demo.note"))] : [])].filter(Boolean).join(" ") });
      startLesson(sceneProblem(scene.id));
      return;
    }
    if (result.reason === "error") {
      vlog("draw-failed", "the drawing could not be made");
      drawBlock.current = true; // until the learner tries again, the model is told it cannot draw, so it does not promise a picture it cannot make
      setStage({ k: "concept", retry: true });
      return tell(say("ui.draw.error"));
    }
    setStage({ k: "idle" });
    if (result.reason === "said") return tell(result.message, helpExtra(result.helplines));
    if (result.reason === "disabled") {
      drawOff.current = true;
      return tell(say("ui.ask.disabled"));
    }
    if (result.reason === "declined") return tell(say("ui.draw.declined"));
    tell(say(result.reason === "consent" ? "ui.ask.consent" : "ui.ask.limit"));
  }

  async function askNow() {
    if (!deps.ask) return;
    const epoch = epochRef.current;
    const mine = ++askRef.current;
    setStage({ k: "asking" });
    let result: AskResult;
    try {
      result = await deps.ask(typedRef.current);
    } catch {
      result = { ok: false, reason: "error" };
    }
    if (epoch !== epochRef.current || mine !== askRef.current || !alive.current) return;
    if (result.ok) {
      setStage({ k: "answered" });
      tell(result.text, { note: jarvisDemoEnabled() ? `${result.label} ${copy(say("ui.demo.note"))}` : result.label });
      return;
    }
    if (result.reason === "error") {
      setStage({ k: "concept", retry: true });
      tell(say("ui.ask.error"));
      return;
    }
    setStage({ k: "idle" });
    if (result.reason === "said") return tell(result.message, helpExtra(result.helplines));
    if (result.reason === "disabled") tell(say("ui.ask.disabled"));
    else tell(say(result.reason === "consent" ? "ui.ask.consent" : "ui.ask.limit"));
  }

  // ---- what the learner sends ----
  function cancelSend() {
    if (sendTimer.current) clearTimeout(sendTimer.current);
    sendTimer.current = null;
    setSending(false);
  }

  function submit(text: string) {
    submitAt.current = Date.now();
    cancelSend();
    speaker.stop(); // the learner spoke: Brownie's earlier words, spoken or waiting, end here
    askRef.current++;
    draftRef.current = "";
    setDraft("");
    push({ who: "you", text });
    const st = stageRef.current;
    const ses = sessionRef.current;
    const cmd = screenCommand(text);
    if (cmd) {
      setError(null);
      runCommand(cmd);
      return;
    }
    // A reply in words (a question, a new request) is not an answer: it falls through and is treated as a new message below.
    if (st.k === "missing") {
      const m = st.problem.missing[0];
      const r = readReply(text, { unit: m.unit, displayUnit: m.displayUnit, scale: m.scale });
      if (r.k === "value") {
        try {
          afterProblem(deps.complete(st.problem, m.key, r.value));
        } catch {
          setStage({ k: "idle" });
          tell(say("ui.error.generic"));
        }
        return;
      }
      if (r.k !== "words") return setError(copy(say(r.k === "wrongUnit" ? "ui.attempt.wrongunit" : "ui.missing.unreadable")));
    } else if (st.k === "lesson" && ses?.phase === "attempt" && ses.attemptSpec) {
      const r = readReply(text, ses.attemptSpec);
      if (r.k === "value") {
        setError(null);
        const said = jarvisDoorsEnabled() && !sureUsed.current ? sure : null;
        sureUsed.current = true; // asked once per lesson, answered or not
        calib.current = said ? { sure: said } : null;
        setSure(null);
        runnerRef.current?.dispatch({ t: "attempt", value: r.value });
        // after Brownie's own reply: show whether the feeling of knowing matched the result (only the two cases worth saying)
        const c = calib.current as { sure: Sure; correct?: boolean } | null;
        if (c && c.correct === false && c.sure === "very") calibLine.current = say("ui.sure.wrong_very");
        else if (c && c.correct === true && c.sure === "guess") calibLine.current = say("ui.sure.right_guess");
        calib.current = null;
        return;
      }
      if (r.k === "stuck" || r.k === "hint") {
        setError(null);
        runnerRef.current?.dispatch({ t: r.k });
        return;
      }
      if (r.k !== "words") {
        setError(copy(say(r.k === "wrongUnit" ? "ui.attempt.wrongunit" : "ui.attempt.unreadable")));
        runnerRef.current?.dispatch({ t: "attempt_unreadable" });
        return;
      }
    }
    // Help asked for in the middle of a lesson ("i dont get it", "explain simpler", "hint", "i give up") is not a new problem:
    // it keeps the lesson, its picture and its choices, and answers the step the learner is on.
    if (st.k === "lesson" && ses && ses.phase !== "done") {
      const need = helpIntent(text);
      // with the live conversation on, "i do not understand this part" is a question for Brownie's AI (and its notice), not a nudge
      if (need && !(need === "confused" && canConverse)) {
        setError(null);
        runnerRef.current?.dispatch({ t: ses.phase === "explore" ? (need === "stuck" ? "stuck" : "hint") : "simpler" });
        return;
      }
    }
    // While a 3D picture is open, a short message that names one of its parts asks about that part, exactly like tapping it
    if (scene3d && lesson?.figure && st.k === "lesson") {
      const id = partInText(text, scene3d.parts.map((p) => ({ id: p.id, label: copy(p.label) })));
      const said = id ? partSay(lesson.figure, `n:${id}:3d`) : null;
      if (id && said) {
        setError(null);
        setPicHidden(false);
        setPickedPart(id);
        return tell(said);
      }
    }
    // At the start, a short "maths" or "I want to learn light" picks the subject or the topic.
    if (st.k === "welcome") {
      const start = startRoute(text);
      if (start.k === "gap") {
        typedRef.current = text; // kept so a "tell the team" request can say what was asked
        setError(null);
        return showGap(start.gap);
      }
      if (start.k === "topic") return pickTopic(start.id);
      if (start.k === "subject") return pickSubject(start.id);
    }
    if (st.k === "topic") {
      const top = matchTopic(text, st.subject);
      if (top) return pickTopic(top.id);
      if (!/\d/.test(text) && text.trim().split(/\s+/).length <= 3) return tell(say("ui.topic.unknown"));
    }
    // Anything else is a new message. The route decides: a new problem ends the old lesson (it stays in the thread as history),
    // while a question for Brownie's AI keeps the picture open so it can be pointed at (see route).
    typedRef.current = text;
    setError(null);
    void route(text);
  }
  submitRef.current = submit;
  // A shared link (/ask?topic=...) opens straight into a lesson on that question, once. It goes through the same submit path, and so the
  // same safety checks, as typing it; the address is cleaned right after so a reload does not start it again.
  useEffect(() => {
    const topic = topicFromSearch(window.location.search);
    if (!topic) return;
    window.history.replaceState(window.history.state, "", window.location.pathname);
    skipIntro();
    submitRef.current(topic);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // a gentle nudge to rest after long use; only when Brownie is not busy or speaking, so it never cuts across a lesson step
  nudgeRef.current = () => {
    if (stage.k === "busy" || stage.k === "asking" || speaking) return false;
    tell(say("ui.break.nudge"));
    return true;
  };

  /** Brownie acts on the screen when the learner asks, and says what it did. */
  /** `quiet`: Brownie is doing it as part of an answer she is already saying, so she does not add a confirmation line of her own. */
  function runCommand(cmd: ScreenCommand, quiet = false) {
    const hasPic = !!lesson?.figure;
    const said = (c: Say) => {
      if (!quiet) tell(c);
    };
    switch (cmd.t) {
      case "mic":
        talkRef.current = false; // the learner said to stop listening
        reopenWaitRef.current = false;
        spokenRef.current = "";
        listenerRef.current?.abort();
        setListening(false);
        return said(say("ui.cmd.mic.off"));
      case "view":
        if (!scene3d) return said(say("ui.cmd.view.none"));
        setView((v) => applyView(v, cmd.op));
        return said(say(`ui.cmd.view.${cmd.op}`));
      case "theme": {
        const next = { ...readComfort(), theme: cmd.mode };
        applyComfort(next);
        saveComfort(next);
        return said(say(cmd.mode === "dark" ? "ui.cmd.theme.dark" : "ui.cmd.theme.light"));
      }
      case "picture":
        if (!hasPic) return said(say("ui.cmd.pic.none"));
        setPicHidden(!cmd.show);
        if (cmd.show) setStageMode("picture");
        return said(say(cmd.show ? "ui.cmd.pic.shown" : "ui.cmd.pic.hidden"));
      case "words":
        if (cmd.show && !lesson) return said(say("ui.cmd.words.none"));
        setShowWords(cmd.show);
        return said(say(cmd.show ? "ui.cmd.words.shown" : "ui.cmd.words.hidden"));
      case "learner":
        setShowLearner(cmd.show);
        return said(say(cmd.show ? "ui.cmd.learner.shown" : "ui.cmd.learner.hidden"));
      case "voice":
        if (!voiceReady) return said(say("ui.cmd.voice.none"));
        setVoiceReplies(cmd.on, false); // for this visit only: a mis-heard word must never switch her off for good
        if (quiet) return;
        return push({ who: "brownie", text: copy(say(cmd.on ? "ui.cmd.voice.on" : "ui.cmd.voice.off")) });
      case "pace":
        writeFlag(PACE_KEY, cmd.slow);
        setSlow(cmd.slow);
        speaker.setRate(cmd.slow ? SLOW_RATE : 1);
        return said(say(cmd.slow ? "ui.cmd.pace.slow" : "ui.cmd.pace.normal"));
      case "stage":
        if (!hasStage) setBoardOpen(true); // no lesson behind it: open the panel on its own, as a blank whiteboard (or the video area, which says honestly there is none yet)
        setPicHidden(false);
        setStageMode(cmd.mode);
        return said(say(cmd.mode === "board" ? "ui.cmd.stage.board" : "ui.cmd.stage.video"));
      case "askpic":
        if (!hasPic) return said(say("ui.cmd.pic.none"));
        setPicHidden(false);
        setAskPic(true);
        return said(say("ui.ask.picture.on"));
      case "clean":
        setAskPic(false);
        setPicHidden(true);
        setShowWords(false);
        setShowLearner(false);
        return said(say("ui.cmd.clean"));
      case "new":
        return reset();
    }
  }

  function onDraft(text: string) {
    cancelSend();
    if (text !== draftRef.current) speaker.stop(); // starting to type stops the voice at once, as a person stops talking when you speak
    if (listenerRef.current?.active) {
      listenerRef.current.abort();
      setListening(false);
    }
    talkRef.current = false;
    draftRef.current = text;
    setDraft(text);
  }

  // ---- the microphone ----
  function scheduleSend(beat = SEND_BEAT_MS) {
    cancelSend();
    setSending(true);
    sendTimer.current = setTimeout(() => {
      sendTimer.current = null;
      setSending(false);
      const text = draftRef.current;
      spokenRef.current = "";
      if (alive.current && text.trim()) submitRef.current(text);
    }, beat);
  }

  function micFailed(kind: ListenError, l: MicEngine) {
    if (listenerRef.current !== l || !alive.current) return;
    setListening(false);
    if (kind === "silent") return; // quiet is normal while the mic stays on: the round ends and onEnd listens again, saying nothing
    talkRef.current = false;
    // A service that cannot be reached will fail the same way every time, so stop offering a mic that only leads to errors.
    if (kind === "network") {
      // The browser's service cannot be reached: listening on the device is the way forward, if this device can do it.
      if (deps.local && localAsrCapable() && localAsrSupports(micLang) && !localRef.current && readChoice(LOCAL_LISTEN_KEY) !== false) {
        if (readChoice(LOCAL_LISTEN_KEY) === true) {
          void loadLocal(true);
          return;
        }
        setLocalOffer(true);
        return tell(say("ui.mic.network.local"));
      }
      switchMicOff();
      return tell(say("ui.mic.network"));
    }
    if (kind === "denied") {
      deniedRef.current += 1;
      if (deniedRef.current >= 2) {
        switchMicOff();
        return tell(say("ui.mic.denied.off"));
      }
      return tell(say("ui.mic.denied"));
    }
    tell(say("ui.mic.error"));
  }
  function switchMicOff() {
    micRef.current = false;
    setMicReady(false);
    listenerRef.current = null;
    setListening(false);
  }

  /** Downloads the on-device speech model (once), then starts listening with it. */
  async function loadLocal(startAfter: boolean) {
    const a = deps.local;
    if (!a) return;
    localRef.current = true;
    a.subscribe((state, pct) => {
      if (alive.current) setLocalPct(state === "loading" ? pct : null);
    });
    const ok = await a.start();
    a.subscribe(null);
    if (!alive.current) return;
    setLocalPct(null);
    if (ok) {
      if (startAfter) {
        push({ who: "brownie", text: copy(say("ui.local.ready")) });
        beginListening(true);
      }
      return;
    }
    localRef.current = false;
    switchMicOff();
    tell(say("ui.local.failed"));
  }

  function beginListening(fromTap: boolean) {
    if (!micRef.current) return;
    if (localRef.current) {
      // on-device listening: nothing leaves the device, so no "may be sent to its maker" notice; the model may need fetching first
      const a = deps.local;
      if (!a) return;
      if (!a.ready) {
        if (readChoice(LOCAL_LISTEN_KEY) === true) void loadLocal(true);
        else if (fromTap) setLocalOffer(true);
        return;
      }
    } else if (readChoice(MIC_OK_KEY) !== true) {
      if (fromTap) setMicNotice(true); // the first time, the notice comes before the microphone
      return;
    }
    if (fromTap) {
      speaker.stop(); // the learner tapping the mic stops speech at once; a mic reopening on its own never cuts Brownie off
      cancelSend(); // and a pending send is dropped; a reopening mic must not drop one that is waiting for its pause
    }
    listenerRef.current?.abort();
    if (localRef.current && !localAsrSupports(micLang)) {
      // Only the on-device model is available here and it cannot hear this language: say so instead of listening badly.
      setMicLang("en");
      writeFlag(MIC_LANG_KEY, false);
      return tell(say("ui.mic.local.hindi"));
    }
    const l: MicEngine = localRef.current && deps.local ? new LocalListener(deps.local, micLang, deps.capture) : new Listener(micLang, () => hintsRef.current);
    listenerRef.current = l;
    reopenWaitRef.current = false;
    if (fromTap) {
      talkRef.current = true; // from here the mic stays on until the learner says or taps it off
      silentRef.current = 0;
      micFastFails.current = 0;
      micHeardAt.current = Date.now();
      spokenRef.current = "";
    }
    micStartedAt.current = Date.now();
    setMicNotice(false);
    setListening(true);
    l.start({
      onInterim: (t) => {
        if (listenerRef.current === l) {
          if (speaker.speaking) {
            // The mic stays on while she talks. Her own voice coming back is ignored; anything else is the learner, and she stops for them.
            if (!isInterrupt(t) && (isEchoLoose(t, recentSaid.current) || t.trim().split(/\s+/).length < 2)) return;
            vlog("barge-in", "the learner spoke over Brownie: she stops");
            speaker.stop();
          }
          const shown = spokenRef.current ? `${spokenRef.current} ${t}` : t;
          draftRef.current = shown;
          setDraft(shown);
          if (sendTimer.current) scheduleSend(pauseBeat(shown)); // still talking: the send waits for the next natural pause
        }
      },
      onFinal: (t) => {
        if (listenerRef.current !== l) return;
        if (speaker.speaking) {
          if (!isInterrupt(t) && isEchoLoose(t, recentSaid.current)) return; // her own voice, heard through the speakers
          vlog("barge-in", "the learner spoke over Brownie: she stops");
          speaker.stop();
        } else if (isEcho(t, recentSaid.current)) {
          vlog("mic-echo-dropped", "what the mic heard was Brownie's own voice");
          return; // not the learner
        }
        if (process.env.NEXT_PUBLIC_VOICE_DEBUG === "2") vlog("mic-heard", `lang=${micLang} chose=${JSON.stringify(t).slice(0, 220)}`);
        silentRef.current = 0;
        micFastFails.current = 0;
        micHeardAt.current = Date.now();
        spokenRef.current = spokenRef.current ? `${spokenRef.current} ${t}` : t; // phrases add up; only a pause sends them
        draftRef.current = spokenRef.current;
        setDraft(spokenRef.current);
        scheduleSend(pauseBeat(spokenRef.current)); // a finished sentence goes sooner; one that trails off waits longer
      },
      onError: (kind) => micFailed(kind, l),
      onEnd: () => {
        if (listenerRef.current !== l) return;
        setListening(false);
        if (talkRef.current) keepMicOn(); // the browser closed this round (a pause, a time limit): listen again
      },
    });
  }

  /** The mic is meant to stay on: a round that ended is followed by another, unless it has been quiet far too long or starting keeps failing. */
  function keepMicOn() {
    if (!talkRef.current || !alive.current) return;
    if (Date.now() - micHeardAt.current > MIC_IDLE_LIMIT_MS) {
      talkRef.current = false;
      push({ who: "brownie", text: copy(say("ui.mic.idle.off")) });
      return;
    }
    if (Date.now() - micStartedAt.current < MIC_FAST_FAIL_MS) {
      micFastFails.current += 1;
      if (micFastFails.current >= MIC_MAX_FAST_FAILS) {
        talkRef.current = false;
        tell(say("ui.mic.error"));
        return;
      }
    } else micFastFails.current = 0;
    setTimeout(() => reopenRef.current(), Math.min(1500, 250 * (micFastFails.current + 1)));
  }

  /** English or Hindi: the engine listens for one language at a time, and Hindi spoken to an English engine comes out as the wrong words. */
  /** Pick Brownie's voice: a woman's or a man's. Says one short line so the learner hears it at once. */
  function chooseGender(g: VoiceGender, sample: boolean) {
    writeGender(g);
    setGender(g);
    liveRef.current?.setVoice(g);
    if (sample) {
      speaker.stop();
      speaker.say(copy(say("ui.voice.pick.sample")));
    }
  }

  /** The short "where are you" check: ask one question at a time; each wrong tap names the gap, plainly and kindly. */
  function startProbe() {
    probeAnswers.current = {};
    setStage({ k: "probe", q: 0 });
    tell(say("ui.probe.intro"));
    tell(QUESTIONS[0].ask);
  }
  function pickProbe(q: number, optionId: string) {
    const question = QUESTIONS[q];
    probeAnswers.current[question.id] = optionId;
    const gap = gapOf(question.id, optionId);
    tell(gap ? `Not quite, and that is a very common idea. ${gap.fix}` : question.right);
    if (q + 1 < QUESTIONS.length) {
      setStage({ k: "probe", q: q + 1 });
      tell(QUESTIONS[q + 1].ask);
      return;
    }
    const found = gapsFound(probeAnswers.current);
    vlog("probe-done", `gaps=${found.map((g) => g.id).join(",") || "none"}`);
    tell(summary(probeAnswers.current));
    if (!found.length) {
      setStage({ k: "idle" });
      return;
    }
    keepNotes(found.map((g) => g.id)); // always noted on this device, so Brownie can start from it next time; the learner can delete it
  }
  /** The "where do I start" check on equations: one question at a time, up or down a step, at most three. Then teach from there. */
  function startLevel() {
    setStage({ k: "level", rung: 2, history: [] });
    tell(say("ui.level.intro"));
    tell(levelQuestion(2).ask);
  }
  function pickLevel(rung: Rung, history: Attempt[], optionId: string) {
    const q = levelQuestion(rung);
    const h = [...history, { rung, optionId }];
    const slip = gapOfAttempt(h[h.length - 1]);
    tell(slip ? say("ui.level.wrong", { fix: GAPS[slip]?.fix ?? "" }) : q.right);
    const next = nextRung(h);
    if (next) {
      setStage({ k: "level", rung: next, history: h });
      tell(levelQuestion(next).ask);
      return;
    }
    vlog("level-done", `start=${startRung(h)} gaps=${levelGaps(h).join(",") || "none"}`);
    tell(say(`ui.level.start.${startRung(h)}`));
    const found = levelGaps(h);
    if (found.length) keepNotes(found); // noted on this device only, so the quick checks can follow; the learner can delete it
    else setStage({ k: "idle" });
    tell(say("ui.level.try"));
    const problem = practiceFor(h);
    window.setTimeout(() => submitRef.current(problem), 700); // a beat, so the lines above land before the problem is sent
  }
  const store = () => window.localStorage;
  /** With the doors on, notes follow the 2, 7, 30 day checks; otherwise the older rule. */
  const spaced = jarvisDoorsEnabled();
  function refreshNotes(all: Note[]) {
    const now = new Date();
    setNotes(spaced ? spacedActive(all, now) : activeNotes(all, now));
    setSorted(spaced ? sortedNotes(all) : []);
  }
  function whenText(n: Note) {
    const left = daysUntilDue(n, new Date());
    return copy(left <= 0 ? say("ui.map.due") : left === 1 ? say("ui.map.tomorrow") : say("ui.map.in", { n: left }));
  }
  useEffect(() => {
    try {
      refreshNotes(readNotes(store()));
    } catch {
      /* storage blocked: no notebook */
    }
  }, []);
  // When a lesson ends after the concave-mirror mistakes, note them on this device (never sent), so a quick check with new numbers can follow on a later day.
  const keptRef = useRef<Session | null>(null);
  useEffect(() => {
    if (!jarvisRecheckEnabled() || !session || session.phase !== "done" || keptRef.current === session) return;
    keptRef.current = session;
    const gaps = opticsGapsFor(session.mistakes);
    if (!gaps.length) return;
    try {
      refreshNotes(addNotes(store(), gaps, new Date()));
      tell(say("ui.remember.saved"));
    } catch {
      /* storage blocked: no note */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);
  function keepNotes(gaps: string[]) {
    refreshNotes(addNotes(store(), gaps, new Date()));
    setStage({ k: "idle" });
    tell(say("ui.remember.saved"));
  }
  /** One quick question from last time. With the doors on, a check that is due comes first; any open idea can still be practised. */
  function startWarm(onlyDue = false) {
    const pool = spaced && onlyDue ? dueNotes(notes, new Date()) : notes;
    const ordered = spaced ? [...pool].sort((a, b) => Number(daysUntilDue(a, new Date()) > 0) - Number(daysUntilDue(b, new Date()) > 0)) : pool;
    for (const n of ordered) {
      const q = twinFor(n.gap);
      if (!q) continue;
      setStage({ k: "warm", gap: n.gap, q });
      tell(`Last time we found something to work on: ${GAPS[n.gap]?.name ?? "an idea"}. One quick question.`);
      tell(q.ask);
      return;
    }
  }
  function pickWarm(gap: string, q: ProbeQuestion, optionId: string) {
    const wrong = q.options.find((o) => o.id === optionId)?.gap; // the gap behind a wrong choice, if any
    const correct = !wrong;
    setStage({ k: "idle" });
    const fix = wrong ? GAPS[wrong]?.fix : "";
    if (!spaced) {
      refreshNotes(recordCheck(store(), gap, correct, new Date()));
      tell(correct ? `${q.right} That is one step towards sorting it for good.` : `Not quite, and that is okay. ${fix ?? ""}`);
      return;
    }
    const r = recordSpacedCheck(store(), gap, correct, new Date());
    refreshNotes(r.notes);
    const after = r.notes.find((x) => x.gap === gap);
    const when = after ? whenText(after) : "";
    if (!correct) tell(say("ui.warm.wrong", { fix: fix ?? "" }));
    else if (r.sorted) tell(say("ui.warm.sorted", { right: q.right }));
    else if (r.counted) tell(say("ui.warm.counted", { right: q.right, n: r.step, when }));
    else tell(say("ui.warm.practice", { right: q.right, when }));
  }
  function forgetNote(gap: string) {
    refreshNotes(forget(store(), gap));
  }
  function forgetEverything() {
    refreshNotes(forgetAll(store()));
  }

  /** Door 1: nothing is assumed about the topic. Take the learner to the box and say how this works (one try first, then a hint). */
  function doorStuck() {
    setStage({ k: "idle" });
    tell(say("ui.door.stuck.reply"));
    inputRef.current?.focus();
  }
  /** Door 2: topic examples, plus the short "where are you" check. */
  function doorLearn() {
    setStage({ k: "idle" });
    setShowExamples(true);
    tell(say("ui.door.learn.reply"));
  }
  /** Door 3: the quick checks Brownie kept on this device. With none, say plainly why, so the door is never a dead end. */
  function doorCheckins() {
    const now = new Date();
    if (dueNotes(notes, now).some((n) => twinFor(n.gap))) return startWarm(true);
    setStage({ k: "idle" });
    const next = [...notes].filter((n) => twinFor(n.gap)).sort((a, b) => daysUntilDue(a, now) - daysUntilDue(b, now))[0];
    if (next) tell(say("ui.door.check.later", { name: GAPS[next.gap]?.name ?? "an idea", when: whenText(next) }));
    else tell(say("ui.door.check.none"));
  }

  function switchMicLang() {
    const next = micLang === "en" ? "hi" : "en";
    if (next === "hi" && localRef.current) return tell(say("ui.mic.local.hindi")); // the on-device model cannot hear Hindi
    setMicLang(next);
    writeFlag(MIC_LANG_KEY, next === "hi");
    if (listenerRef.current?.active) {
      listenerRef.current.abort();
      listenerRef.current = null;
      setListening(false);
      setTimeout(() => reopenRef.current(), 200); // listens again in the new language
    }
  }

  function toggleMic() {
    if (listenerRef.current?.active || talkRef.current) {
      talkRef.current = false; // the learner turned it off
      reopenWaitRef.current = false;
      spokenRef.current = "";
      listenerRef.current?.stop();
      setListening(false);
      return;
    }
    beginListening(true);
  }

  /** Talk mode: after Brownie finishes speaking, the mic opens again when an answer is expected. */
  function reopen() {
    if (!talkRef.current || !alive.current || listenerRef.current?.active) return; // the mic listens while she speaks too, so the learner can cut in
    const settle = 700 - (Date.now() - speechEndedAt.current); // her last words still ring in the room for a moment
    if (settle > 0) {
      setTimeout(() => reopenRef.current(), settle);
      return;
    }
    const st = stageRef.current;
    const ses = sessionRef.current;
    const waiting = st.k === "busy" || st.k === "asking" || (st.k === "lesson" && ses?.phase === "reveal");
    if (waiting) {
      reopenWaitRef.current = true;
      return;
    }
    reopenWaitRef.current = false;
    beginListening(false);
  }
  reopenRef.current = reopen;

  useEffect(() => {
    if (reopenWaitRef.current && talkRef.current) reopen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, session?.phase]);

  function consent(ok: boolean) {
    writeFlag(MIC_OK_KEY, ok);
    setMicNotice(false);
    if (ok) beginListening(true); // this tap is the gesture the browser needs
    else inputRef.current?.focus();
  }

  // ---- voice replies ----
  function setVoiceReplies(next: boolean, persist = true) {
    voiceRef.current = next;
    setVoice(next);
    if (persist) writeFlag(VOICE_KEY, next);
    speaker.set(next);
    if (!next) {
      reopenWaitRef.current = false;
      return;
    }
    const last = [...msgs].reverse().find((m) => m.who === "brownie");
    if (last) speaker.say(last.text); // this tap is the gesture browsers need
  }

  function setPace(nextSlow: boolean) {
    writeFlag(PACE_KEY, nextSlow);
    setSlow(nextSlow);
    speaker.setRate(nextSlow ? SLOW_RATE : 1);
  }

  function toggleOn(next: boolean) {
    setOn(next);
    writeFlag(TUTOR_ON_KEY, next);
    if (!next) {
      runnerRef.current?.dispose();
      listenerRef.current?.abort();
      listenerRef.current = null;
      setListening(false);
      talkRef.current = false;
      speaker.stop();
    }
  }

  const dispatch = (e: SessionEvent) => runnerRef.current?.dispatch(e);

  // ---- quick replies under Brownie's newest message ----
  const withEcho = (a: BarAction): BarAction => ({
    ...a,
    onPick: () => {
      echo(copy(a.label));
      a.onPick();
    },
  });
  const planNow = planRef.current;
  const planNext = planNow ? topicById(planNow.topic)?.plan[planNow.index + 1] : undefined;
  const isScene = lastProblemRef.current?.family === "scene";
  const practiceOffer = stage.k === "lesson" && session?.phase === "done" && (!!deps.practice || !!planNext || isScene) && !!lastProblemRef.current;
  // The understanding gate: a lesson that had a wrong turn is not "done". Brownie asks for one more with new numbers, and goes on asking
  // (the lesson re-teaches each time) until it is got right with no wrong turn, up to MAX_CHECKS, then says so honestly.
  const needsCheck = practiceOffer && !isScene && session?.understood === false && practiceRef.current < MAX_CHECKS;
  const reportAction = (back: Stage) =>
    deps.report ? [{ id: "report", kind: "secondary" as const, label: say("ui.answer.report"), onPick: () => { setStage({ k: "reporting", back }); tell(say("ui.answer.report.ask")); } }] : [];
  let actions: BarAction[] = [];
  if (stage.k === "welcome") {
    actions = SUBJECTS.map((s) => ({ id: s.id, kind: "choice", label: say(`ui.subject.${s.id}`), onPick: () => pickSubject(s.id) }));
  } else if (stage.k === "warm") {
    const { gap, q } = stage;
    actions = q.options.map((o) => ({ id: o.id, kind: "choice", label: { key: o.text }, onPick: () => pickWarm(gap, q, o.id) }));
  } else if (stage.k === "level") {
    const { rung, history } = stage;
    actions = levelQuestion(rung).options.map((o) => ({ id: o.id, kind: "choice", label: { key: o.text }, onPick: () => pickLevel(rung, history, o.id) }));
  } else if (stage.k === "probe") {
    const q = stage.q; // the label is the choice's own words: copy() hands back a key it does not know as it is
    actions = QUESTIONS[q].options.map((o) => ({ id: o.id, kind: "choice", label: { key: o.text }, onPick: () => pickProbe(q, o.id) }));
  } else if (stage.k === "topic") {
    const sub = subjectById(stage.subject);
    actions = [
      ...(sub?.topics ?? []).map((id): BarAction => ({ id, kind: "choice", label: say(`ui.topic.${id}`), onPick: () => pickTopic(id) })),
      { id: "problem", kind: "secondary", label: say("ui.topic.problem"), onPick: chooseProblemHelp },
    ];
  } else if (stage.k === "focus") {
    const topic = stage.topic;
    actions = [
      { id: "problem", kind: "choice", label: say("ui.focus.problem"), onPick: chooseProblemHelp },
      { id: "flow", kind: "primary", label: say("ui.focus.flow"), onPick: () => {
        setStage({ k: "class", topic });
        tell(say("ui.class.ask"));
      } },
    ];
  } else if (stage.k === "class") {
    const topic = stage.topic;
    actions = [
      ...CLASSES.map((n): BarAction => ({ id: `c${n}`, kind: "choice", label: say("ui.class.n", { n }), onPick: () => startPlan(topic, n) })),
      { id: "unsure", kind: "secondary", label: say("ui.class.unsure"), onPick: () => startPlan(topic, "") },
    ];
  } else if (stage.k === "confirm") {
    const problem = stage.problem;
    actions = [
      { id: "yes", kind: "primary", label: say("ui.confirm.yes"), onPick: () => startLesson(problem) },
      {
        id: "no",
        kind: "secondary",
        label: say("ui.confirm.no"),
        onPick: () => {
          setStage({ k: "idle" });
          tell(say("ui.confirm.retype"));
        },
      },
    ];
  } else if (stage.k === "choose") {
    actions = stage.choices.map((c) => ({ id: c.id, kind: "choice", label: c.label, onPick: () => void route(typedRef.current, c.id) }));
  } else if (stage.k === "lesson" && session && !practiceOffer) {
    // hint and stuck live above the message box, so each shows once
    const inHintBar = HELP_PHASES.includes(session.phase);
    actions = session.actions.filter((a) => !(inHintBar && (a.id === "hint" || a.id === "stuck"))).map((a) => ({ id: a.id, kind: a.kind, label: a.label, onPick: () => dispatch(a.event) }));
  } else if (practiceOffer && isScene) {
    const sceneId = String((lastProblemRef.current as ParsedProblem).extra?.sceneId ?? "");
    actions = [
      { id: "replay", kind: "primary", label: say("ui.scene.replay"), onPick: () => startScene(sceneId) },
      {
        id: "another",
        kind: "secondary",
        label: say("ui.scene.another"),
        onPick: () => {
          endLesson();
          setStage({ k: "welcome" });
          tell(say("ui.scene.another.reply"));
        },
      },
      ...reportAction(stage),
    ];
  } else if (practiceOffer) {
    const base = lastProblemRef.current as ParsedProblem;
    actions = [
      ...(planNext && planNow && !needsCheck
        ? [
            {
              id: "plannext",
              kind: "primary" as const,
              label: say("ui.plan.next", { step: copy(say(`ui.plan.step.${planNext.id}`)) }),
              onPick: () => void beginPlanStep(planNow.topic, planNow.index + 1),
            },
          ]
        : []),
      {
        id: "practice",
        kind: planNext && !needsCheck ? "choice" : "primary",
        label: say(needsCheck ? "ui.check.go" : "ui.practice.another"),
        onPick: () => {
          // a problem made ahead in the background comes first; otherwise one is made now
          const q = queueRef.current;
          const qi = q.findIndex((p) => p.family === base.family && String(p.extra?.kind ?? "") === String(base.extra?.kind ?? ""));
          const next = qi >= 0 ? q.splice(qi, 1)[0] : deps.practice?.(base, practiceRef.current);
          if (!next) return tell(say("ui.practice.none"));
          practiceRef.current += 1;
          tell(needsCheck ? say("ui.check.intro") : say("ui.practice.intro", { n: practiceRef.current }));
          // the new numbers are said in words too, not only drawn in the picture, so a learner who cannot see the figure can answer
          if (!next.missing.length) tell(deps.readBack(next));
          startLesson(next);
        },
      },
      {
        id: "new",
        kind: "secondary",
        label: say("ui.practice.new"),
        onPick: () => {
          endLesson();
          setStage({ k: "idle" });
          tell(say("ui.practice.new.reply"));
        },
      },
    ];
  } else if (stage.k === "gap") {
    const gap = stage.gap;
    actions = [
      ...(canAsk ? [{ id: "ask", kind: "primary" as const, label: say("ui.gap.words"), onPick: () => void askNow() }] : []),
      ...(deps.requestTopic && !stage.sent ? [{ id: "team", kind: (canAsk ? "choice" : "primary") as "choice" | "primary", label: say("ui.gap.request"), onPick: () => void tellTeam(gap) }] : []),
    ];
  } else if (stage.k === "concept" && canAsk) {
    actions = [
      ...(deps.draw ? [{ id: "draw", kind: "primary" as const, label: say(stage.retry ? "ui.draw.retry" : "ui.draw.button"), onPick: () => void drawNow() }] : []),
      stage.retry && canConverse
        ? { id: "words", kind: "choice" as const, label: say("ui.draw.words"), onPick: () => { const said = copy(say("ui.draw.words.said")); push({ who: "you", text: said }); void converseNow(said); } } // after a failed drawing: keep talking, in words
        : { id: "ask", kind: deps.draw ? ("choice" as const) : ("primary" as const), label: say(stage.retry ? "ui.ask.retry" : "ui.concept.button"), onPick: () => void askNow() },
    ];
  } else if (stage.k === "converse") {
    actions = [
      ...stage.options.map((o) => ({ id: `o:${o}`, kind: "choice" as const, label: say("ui.literal", { text: o }), onPick: () => submit(o) })),
      ...reportAction(stage),
    ];
  } else if (stage.k === "nudged") {
    const data = stage.data;
    actions = [
      { id: "reveal", kind: "primary", label: say("ui.answer.reveal"), onPick: () => revealAnswer(data) },
      { id: "try", kind: "choice", label: say("ui.answer.try"), onPick: () => { setStage({ k: "idle" }); tell(say("ui.answer.try.reply")); } },
    ];
  } else if (stage.k === "answer_blocked") {
    const reason = stage.reason;
    actions = [
      {
        id: "go",
        kind: "primary",
        label: say(reason === "signup" ? "ui.answer.signup.button" : "ui.answer.agreement.button"),
        onPick: () => window.location.assign(reason === "signup" ? "/login" : "/agreement"),
      },
    ];
  } else if (stage.k === "reporting") {
    const { data, back } = stage;
    // One tap sends one report: the chips go away at once (the stage changes before the answer comes back).
    actions = [
      ...REPORT_REASONS.map((code) => ({
        id: `r:${code}`,
        kind: "choice" as const,
        label: say(`ui.answer.report.${code}`),
        onPick: () => {
          if (reportSending.current) return;
          reportSending.current = true;
          setStage(data ? { k: "revealed", data, reported: true } : (back ?? { k: "idle" }));
          void (deps.report?.(code) ?? Promise.resolve(false)).then((sent) => {
            reportSending.current = false;
            if (!alive.current) return;
            if (!sent && data) setStage((cur) => (cur.k === "revealed" ? { ...cur, reported: false } : cur));
            tell(say(sent ? "ui.answer.report.thanks" : "ui.answer.report.fail"));
          });
        },
      })),
      { id: "r:cancel", kind: "secondary" as const, label: say("ui.answer.report.cancel"), onPick: () => setStage(data ? { k: "revealed", data } : (back ?? { k: "idle" })) },
    ];
  } else if (stage.k === "revealed") {
    const shown = stage.data;
    actions = [
      ...stage.data.followUps.map((q) => ({ id: `f:${q}`, kind: "choice" as const, label: say("ui.literal", { text: q }), onPick: () => submit(q) })),
      { id: "another", kind: "choice" as const, label: say("ui.ask.another"), onPick: () => { setStage({ k: "idle" }); tell(say("ui.ask.another.reply")); } },
      ...(deps.report && !stage.reported
        ? [{ id: "report", kind: "secondary" as const, label: say("ui.answer.report"), onPick: () => { setStage({ k: "reporting", data: shown }); tell(say("ui.answer.report.ask")); } }]
        : []),
    ];
  } else if (stage.k === "answer_failed") {
    const again = stage.text;
    actions = [{ id: "again", kind: "primary", label: say("ui.ask.retry"), onPick: () => void answerNow(again) }];
  } else if (stage.k === "answered") {
    actions = [
      ...reportAction(stage),
      {
        id: "numbers",
        kind: "choice",
        label: say("ui.ask.numbers"),
        onPick: () => {
          setStage({ k: "idle" });
          tell(say("ui.ask.numbers.reply"));
        },
      },
      {
        id: "another",
        kind: "choice",
        label: say("ui.ask.another"),
        onPick: () => {
          setStage({ k: "idle" });
          tell(say("ui.ask.another.reply"));
        },
      },
    ];
  }
  actions = actions.map(withEcho);

  const thinking = stage.k === "busy" ? copy(say("ui.loading")) : stage.k === "asking" ? copy(say("ui.ask.thinking")) : null;
  const mode: ComposerMode = stage.k === "missing" ? "missing" : stage.k === "lesson" && session?.phase === "attempt" && session.attemptSpec ? "attempt" : "problem";

  // ---- figure ----
  const figure = useMemo((): { view: FigureView; map: ReturnType<typeof buildDragMap> } | null => {
    if (!lesson?.figure || !session) return null;
    try {
      return { view: deps.renderFigure(lesson.figure, session.figureState), map: buildDragMap(lesson.figure, session.figureState, deps.renderFigure) };
    } catch {
      return null;
    }
    // the drag map only depends on the spec and the cues, but recomputing it is cheap and keeps it correct
  }, [deps, lesson, session]);

  // The newest message scrolls into view (the page, not a box inside it), gently unless the learner asked for less motion.
  useEffect(() => {
    if (!on || msgs.length === lastScrolled.current) return;
    lastScrolled.current = msgs.length;
    // Scroll to a marker just above the pinned message box (the box itself is sticky, so it is always "in view"), leaving room for it.
    const end = endRef.current;
    if (!end) return;
    end.style.scrollMarginBottom = `${(dockRef.current?.offsetHeight ?? 0) + 8}px`;
    end.scrollIntoView?.({ block: "end", behavior: reducedMotion() ? "auto" : "smooth" });
  }, [msgs.length, on]);

  // The bottom bar changes height (a notice, a progress line, the Stop button): keep the newest replies clear of it.
  const keepClear = useCallback(() => {
    const dock = dockRef.current;
    const end = endRef.current;
    if (!dock || !end) return;
    end.style.scrollMarginBottom = `${dock.offsetHeight + 8}px`;
    const quick = quickRef.current?.getBoundingClientRect();
    if (!quick || quick.height <= 0 || quick.top >= window.innerHeight) return;
    let by = quick.bottom - (dock.getBoundingClientRect().top - 8); // how far the bar covers the newest replies
    if (by <= 0) return;
    // On a phone the picture is pinned at the top: never scroll the newest message up under it.
    if (window.innerWidth < 960) {
      const hero = document.querySelector(".jv-hero")?.getBoundingClientRect();
      const pic = document.querySelector(".jv-vis:not(.is-hidden)")?.getBoundingClientRect();
      if (hero && pic) by = Math.min(by, Math.max(0, hero.top - pic.bottom - 6));
    }
    if (by > 0) window.scrollBy({ top: by, behavior: "auto" });
  }, []);
  useEffect(() => {
    const dock = dockRef.current;
    if (!on || !dock || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => keepClear());
    ro.observe(dock);
    return () => ro.disconnect();
  }, [on, keepClear]);
  useEffect(() => {
    if (!on) return;
    // Once now, and again after a gentle scroll to a new message has finished (it aims at where the bar was when it started).
    const id = requestAnimationFrame(() => keepClear());
    const later = setTimeout(() => keepClear(), 900);
    return () => {
      cancelAnimationFrame(id);
      clearTimeout(later);
    };
  }, [on, keepClear, speaking, neuralOffer, neuralPct, micNotice, listening, msgs.length, stage.k, actions.map((x) => x.id).join(",")]); // the replies can appear after the last message

  // Focus follows the step: the quick replies if there are any, otherwise the message box (not on touch screens, where it would pop the keyboard).
  const quickKey = actions.map((a) => a.id).join(",");
  useEffect(() => {
    if (!on || stage.k === "busy" || stage.k === "asking" || (stage.k === "welcome" && msgs.length === 1)) return; // the first hello waits: no ring on a button nobody chose
    const first = quickRef.current?.querySelector<HTMLElement>("button");
    if (first) first.focus();
    else if (!coarsePointer() || mode !== "problem") inputRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickKey, mode, stage.k, on]);

  const demoBanner = jarvisDemoEnabled() ? <p className="jv-demo" data-testid="jv-demo">{copy(say("ui.demo.banner"))}</p> : null;
  const moreMenu = (
    <HeaderMenu
      tutorOn={on}
      onTutor={toggleOn}
      onNew={reset}
      words={lesson ? { on: showWords } : null}
      onWords={setShowWords}
      learner={{ on: showLearner }}
      onLearner={setShowLearner}
      hindi={jarvisHindiEnabled() ? { on: hindi } : null}
      onHindi={(next) => {
        setHindi(next);
        setHindiState(next);
        writeHindi(window.localStorage, next);
        speaker.stop();
        reset(); // a new conversation, so every line is in one language
      }}
    />
  );
  // With the tutor switched off the page shows this small header; with it on, the header is the top of the conversation (ChatTop).
  const head = (
    <header className="jv-head">
      <div>
        <h1>{copy(say("ui.title"))}</h1>
        <p className="jv-sr">{copy(say("ui.subtitle"))}</p>
      </div>
      {demoBanner}
      {moreMenu}
    </header>
  );

  // the words on screen worth listening for: the open picture and its parts, the buttons, and what Brownie understands
  const hintScene = lesson?.figure?.id === "scene" ? sceneById(String(lesson.figure.data?.sceneId ?? "")) : undefined;
  const hintObject = hintScene?.concept === "object3d" ? hintScene : undefined;
  hintsRef.current = hintWords(COMMAND_WORDS, hintObject ? copy(hintObject.title) : "", ...(hintObject?.parts.map((p) => copy(p.label)) ?? []), ...actions.map((a) => copy(a.label)));

  // a new picture starts turning, at normal size, with its name tags (a hook, so it stays above the early return below)
  const viewKey = lesson?.figure?.id === "scene" ? String(lesson.figure.data?.sceneId ?? "") : "";
  useEffect(() => {
    setView(DEFAULT_VIEW);
  }, [viewKey]);

  if (!on) {
    return (
      <main className="jv jv-off">
        <style>{JARVIS_CSS}</style>
        {head}
        <section className="jv-card" style={{ padding: 14 }} data-testid="jv-off">
          <h2 style={{ margin: "0 0 6px", fontSize: "1.1rem" }}>{copy(say("ui.off.title"))}</h2>
          <p>{copy(say("ui.off.body"))}</p>
          <button type="button" className="jv-btn pri" onClick={() => toggleOn(true)}>{copy(say("ui.off.link"))}</button>
        </section>
      </main>
    );
  }

  const phase = session?.phase;
  const canHelp = stage.k === "lesson" && !!phase && HELP_PHASES.includes(phase);
  const drag = lesson?.figure?.drag;
  const readoutsOn = !!session?.figureState.cues.includes("readouts") && !!figure?.view.readouts.length;
  const hasVis = !!(figure && lesson?.figure && session);
  const zoneEcho = (id: string) => {
    const label = session?.actions.find((a) => a.id === id)?.label;
    if (label) echo(copy(label));
    dispatch({ t: "choose", id });
  };

  // A 3D scene draws with Three.js (loaded on demand); everything else, and any device without WebGL, draws flat.
  const sceneId = lesson?.figure?.id === "scene" ? String(lesson.figure.data?.sceneId ?? "") : "";
  const sceneObj = sceneId ? sceneById(sceneId) : undefined;
  const scene3d = sceneObj?.concept === "object3d" ? sceneObj : undefined;
  // The Director: what the stage shows. A picture lesson opens on the picture; a worked problem with no diagram opens on the board with
  // Brownie writing the verified steps; the learner can switch by hand, and that choice holds until the next lesson.
  const solutionLines = lesson && session ? lesson.solution.steps.length : 0;
  const boardOnly = !hasVis && solutionLines > 0;
  const hasStage = hasVis || boardOnly;
  const blankBoard = boardOpen && !(hasStage && lesson && session);
  const showStage = (hasStage && lesson && session) || blankBoard;
  const stageKey = `${lesson?.id ?? ""}:${scene3d?.id ?? "flat"}`;
  const stageMode: StageMode = stagePick.key === stageKey ? stagePick.mode : hasVis ? "picture" : "board";
  const setStageMode = (m: StageMode) => setStagePick({ mode: m, key: stageKey });
  const script = lesson && session ? boardScript(lesson.solution, copy) : null;
  if (boardMax.current.key !== stageKey) boardMax.current = { key: stageKey, lines: 0, answer: false };
  if (script && session) {
    const p = boardProgress(session.phase, session.beatIndex, script.lines.length, session.won);
    boardMax.current.lines = Math.max(boardMax.current.lines, p.lines);
    boardMax.current.answer = boardMax.current.answer || p.answer;
  }
  const videoSrc: string | null = null; // set when the video engine has made a video for this topic
  const flatCanvas =
    hasVis && figure && lesson?.figure && session ? (
        <FigureCanvas
          view={figure.view}
          cues={session.figureState.cues}
          zonesLive={session.tapZones}
          onZone={zoneEcho}
          band={session.band}
          ask={{
            on: askPic,
            askable: (id) => !!lesson.figure && isAskable(lesson.figure, id),
            label: (id) => {
              const s = lesson.figure ? partSay(lesson.figure, id) : null;
              return s ? copy(s) : id;
            },
            picked: pickedPart,
            onPart: (id) => {
              const s = lesson.figure ? partSay(lesson.figure, id) : null;
              if (!s) return;
              setPickedPart(id);
              tell(s);
            },
          }}
          drag={
            drag
              ? {
                  spec: drag,
                  value: session.figureState.params[drag.param] ?? drag.min,
                  live: session.phase === "explore",
                  map: figure.map,
                  onChange: (value) => dispatch({ t: "drag", param: drag.param, value }),
                }
              : undefined
          }
        />
    ) : null;

  const faceEmotion = emotionFor({ listening, thinking: !!thinking || (holdThinking && !speaking), speaking, mood, idle });
  const notice = activeNotice({ local: localOffer && localPct === null, converse: converseAsk !== null, live: liveOffer, neural: neuralOffer && neuralPct === null, mic: micNotice });
  return (
    <main className="jv">
      <style>{JARVIS_CSS}</style>
      <Rail onNew={reset} />
      <div className={`jv-layout${showStage ? " jv-has-vis" : ""}`}>
        <ChatTop
          topic={scene3d ? copy(scene3d.title) : undefined}
          tags={scene3d ? [scene3d.subject, "3d-lesson"] : []}
          status={copy({ key: statusKey(faceEmotion) })}
          track={stage.k === "lesson" && lesson && session ? <ProgressTrack lesson={lesson} phase={session.phase} /> : null}
          way={<YourWay voice={voiceReady ? { on: voice, onToggle: () => setVoiceReplies(!voice) } : null} slow={voiceReady ? { on: slow, onToggle: () => setPace(!slow) } : null} />}
          menu={moreMenu}
          demo={demoBanner}
        />
        {showStage ? (
          <div className={`jv-vis${picHidden ? " is-hidden" : ""}${phase === "explore" ? " jv-pin" : ""}`}>
            <div id="jv-board" className="jv-board">
              <div className="jv-board-bar">
                <span className="jv-board-name">
                  {stageMode === "picture" ? (scene3d ? copy(scene3d.title) : copy(say("ui.stage.picture.title"))) : stageMode === "board" ? copy(say("ui.stage.board.title")) : copy(say("ui.stage.video.title"))}
                </span>
                {stageMode === "picture" && scene3d ? <span className="jv-board-live">{copy(say("ui.board.live"))}</span> : null}
                <StageModes mode={stageMode} onChange={setStageMode} picture={hasVis} />
                <button type="button" className="jv-win-btn" onClick={() => { setPicHidden(true); setBoardOpen(false); }} aria-expanded={true} aria-controls="jv-board" aria-label={copy(say(hasStage && lesson && session ? "ui.pic.hide" : "ui.stage.close"))} title={copy(say(hasStage && lesson && session ? "ui.pic.hide" : "ui.stage.close"))}>
                  <svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M2 2l8 8M10 2l-8 8" />
                  </svg>
                </button>
              </div>
              <div id="jv-board-panel" role="tabpanel" aria-labelledby={`jv-tab-${stageMode}`} className="jv-tabpanel">
              {stageMode === "picture" && figure ? (
                <>
              <div className="jv-stage">
                {scene3d ? (
                  <Scene3D
                    scene={scene3d}
                    cues={session?.figureState.cues ?? []}
                    pointAt={pointAt}
                    view={view}
                    ask={{
                      on: askPic,
                      picked: pickedPart,
                      onPart: (id) => {
                        const s = lesson?.figure ? partSay(lesson.figure, `n:${id}:3d`) : null;
                        if (!s) return;
                        setPickedPart(id);
                        tell(s);
                      },
                    }}
                    onColors={setPartColors}
                    fallback={flatCanvas}
                  />
                ) : (
                  flatCanvas
                )}
              </div>
              <p className="jv-stage-cap">{copy(say("ui.stage.caption"))}</p>
              {readoutsOn ? (
                <dl className="jv-read" aria-label={copy(say("ui.figure.readouts"))}>
                  {figure.view.readouts.map((r, i) => (
                    <div key={i}>
                      <dt>{copy(r.label)}</dt>
                      <dd>{copy(r.value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
                </>
              ) : stageMode === "board" ? (
                <WhiteBoard notes={script ? { lines: script.lines, shown: boardMax.current.lines, answers: script.answers, showAnswer: boardMax.current.answer } : undefined} />
              ) : (
                <VideoStage src={videoSrc} />
              )}
              </div>
            </div>
            <div className="jv-askbar">
              {picHidden ? (
                <button type="button" className="jv-picbtn" aria-expanded={false} aria-controls="jv-board" onClick={() => setPicHidden(false)}>
                  {copy(say("ui.pic.show"))}
                </button>
              ) : null}
              {!picHidden && hasVis ? (
                <button
                  type="button"
                  className={`jv-picbtn${askPic ? " on" : ""}`}
                  aria-pressed={askPic}
                  onClick={() => {
                    setAskPic(!askPic);
                    setPickedPart(null);
                  }}
                >
                  {copy(say(askPic ? "ui.ask.picture.stop" : "ui.ask.picture"))}
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
        <section className={`jv-chat${stage.k === "welcome" && msgs.length === 1 ? " welcome" : ""}`} aria-label={copy(say("ui.lesson.region"))}>
          {deps.intro && !introDone ? (
            <div className="jv-introbar">
              {introTap ? <span className="jv-introtap">{copy(say("ui.intro.tap"))}</span> : <span />}
              <button type="button" className="jv-skip" onClick={skipIntro} data-testid="jv-skip">
                {copy(say("ui.intro.skip"))}
              </button>
            </div>
          ) : null}
          <Thread msgs={msgs} thinking={thinking} stream={{ on: voiceReady && streamOk, speaking }} terms={scene3d ? scene3d.parts.filter((p) => partColors[p.id]).map((p) => ({ word: copy(p.label), color: partColors[p.id]! })) : undefined} emotion={faceEmotion} />
          {stage.k === "lesson" && lesson && (unitOf(lesson) ?? opticsUnitOf(lesson)) ? <SignoffBadge unit={(unitOf(lesson) ?? opticsUnitOf(lesson))!} /> : null}
          {stage.k === "lesson" && session?.chips.length ? <Chips chips={session.chips} /> : null}
          {deps.intro && introDone && stage.k === "welcome" ? <HomeCards onAsk={submit} onProbe={startProbe} doors={jarvisDoorsEnabled() ? { due: dueNotes(notes, new Date()).filter((n) => twinFor(n.gap)).length, onStuck: doorStuck, onLearn: doorLearn, onCheckins: doorCheckins } : undefined} notebook={{ items: notes.map((n) => ({ gap: n.gap, text: GAPS[n.gap]?.name ?? n.gap, ...(spaced ? { step: stepOf(n), when: whenText(n) } : {}) })), sorted: sorted.map((n) => ({ gap: n.gap, text: GAPS[n.gap]?.name ?? n.gap })), onCheck: () => startWarm(false), onForget: forgetNote, onForgetAll: forgetEverything }} /> : null}
          {deps.improve && introDone && stage.k === "welcome" ? <ImproveSwitch improve={deps.improve} /> : null}
          <ActionBar
            ref={quickRef}
            lettered={stage.k === "lesson"}
            actions={actions.map((a) => ({
              ...a,
              onPick: () => {
                speaker.stop(); // a tap is the learner speaking: what Brownie was saying ends
                a.onPick();
              },
            }))}
          />
          {stage.k === "idle" && !lesson && showExamples ? <Starters onPick={submit} onProbe={jarvisDoorsEnabled() ? startProbe : undefined} onLevel={jarvisDoorsEnabled() ? startLevel : undefined} /> : null}
          <div className="jv-end" ref={endRef} aria-hidden="true" />
          <div className="jv-dock" ref={dockRef}>
            {voiceReady && speaking ? (
              <div className="jv-speakrow">
              <span className="jv-speakline" aria-hidden="true">
                <span className="jv-speak-wave">
                  <i />
                  <i />
                  <i />
                </span>
                {copy({ key: "ui.status.speaking" })}
              </span>
              <button
                type="button"
                className="jv-btn sec jv-stop"
                onClick={() => {
                  speaker.stop();
                  if (talkRef.current) reopenRef.current(); // the mic stays on: it listens again now that Brownie has stopped
                }}
              >
                {copy(say("ui.voice.stop"))}
              </button>
              </div>
            ) : null}
            {jarvisDoorsEnabled() && phase === "attempt" && !sureUsed.current ? <Confidence value={sure} onPick={setSure} /> : null}
            {canHelp && session ? (
              <HintBar
                showHint={phase === "explore" && !session.won}
                hintsUsed={session.hintsUsed}
                onHint={() => dispatch({ t: "hint" })}
                onStuck={() => dispatch({ t: phase === "explore" ? "stuck" : "simpler" })}
                videoOffered={session.videoOffered}
                ladder={phase === "attempt" ? { used: session.helpUsed ?? 0, total: (session.lesson.steps[session.stepIndex] as { hints?: unknown[] } | undefined)?.hints?.length ?? 0 } : undefined}
              />
            ) : null}
            {/* One slot above the composer: at most one notice at a time, never between the answer choices and the help buttons. */}
            {notice === "local" ? (
              <div className="jv-notice" role="group" aria-label={copy(say("ui.local.notice.label"))} data-testid="jv-local-notice">
                <p>{copy(say("ui.local.notice", { mb: DOWNLOAD_MB_ASR }))}</p>
                <div className="jv-acts">
                  <button
                    type="button"
                    className="jv-btn pri"
                    onClick={() => {
                      writeFlag(LOCAL_LISTEN_KEY, true);
                      setLocalOffer(false);
                      void loadLocal(true);
                    }}
                  >
                    {copy(say("ui.local.yes"))}
                  </button>
                  <button
                    type="button"
                    className="jv-btn sec"
                    onClick={() => {
                      writeFlag(LOCAL_LISTEN_KEY, false);
                      setLocalOffer(false);
                      if (!listenSupported() || !localRef.current) switchMicOff();
                      tell(say("ui.mic.network"));
                    }}
                  >
                    {copy(say("ui.local.no"))}
                  </button>
                </div>
              </div>
            ) : null}
            {localPct !== null ? (
              <p className="jv-prep" role="status" data-testid="jv-local-progress">
                {copy(say("ui.local.progress", { pct: localPct }))}
              </p>
            ) : null}
            {notice === "converse" ? (
              <div className="jv-notice" role="group" aria-label={copy(say("ui.converse.notice.label"))} data-testid="jv-converse-notice">
                <p>{copy(say("ui.converse.notice"))}</p>
                <div className="jv-acts">
                  <button
                    type="button"
                    className="jv-btn pri"
                    onClick={() => {
                      writeFlag(CONVERSE_KEY, true);
                      setConverseYes(true);
                      const waiting = converseAsk;
                      setConverseAsk(null);
                      if (waiting) void converseNow(waiting);
                    }}
                  >
                    {copy(say("ui.converse.yes"))}
                  </button>
                  <button
                    type="button"
                    className="jv-btn sec"
                    onClick={() => {
                      writeFlag(CONVERSE_KEY, false);
                      setConverseAsk(null);
                      offerAsk();
                    }}
                  >
                    {copy(say("ui.converse.no"))}
                  </button>
                </div>
              </div>
            ) : null}
            {notice === "live" ? (
              <div className="jv-notice" role="group" aria-label={copy(say("ui.live.notice.label"))} data-testid="jv-live-notice">
                <p>{copy(say("ui.live.notice"))}</p>
                <div className="jv-acts">
                  {(["female", "male"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    className="jv-btn pri"
                    data-testid={`jv-live-yes-${g}`}
                    onClick={() => {
                      writeGender(g);
                      setGender(g);
                      liveRef.current?.setVoice(g);
                      writeFlag(LIVE_VOICE_KEY, true);
                      vlog("voice-notice", "answered yes");
                      setLiveOffer(false);
                      if (liveRef.current) speaker.useLive(liveRef.current);
                      speaker.holdSpeech(false);
                      const missed = silentLine.current; // the line that was silent while the voice was off
                      silentLine.current = null;
                      if (missed) speaker.say(missed);
                    }}
                  >
                    {copy(say(g === "female" ? "ui.live.yes.female" : "ui.live.yes.male"))}
                  </button>
                  ))}
                  <button
                    type="button"
                    className="jv-btn sec"
                    onClick={() => {
                      writeFlag(LIVE_VOICE_KEY, false);
                      vlog("voice-notice", "answered no");
                      setLiveOffer(false);
                      speaker.holdSpeech(false);
                    }}
                  >
                    {copy(say("ui.live.no"))}
                  </button>
                </div>
              </div>
            ) : null}
            {notice === "neural" ? (
              <div className="jv-notice" role="group" aria-label={copy(say("ui.neural.notice.label"))} data-testid="jv-neural-notice">
                <p>{copy(say("ui.neural.notice", { mb: DOWNLOAD_MB }))}</p>
                <div className="jv-acts">
                  <button
                    type="button"
                    className="jv-btn pri"
                    onClick={() => {
                      writeFlag(NEURAL_KEY, true);
                      setNeuralOffer(false);
                      void loadNatural(true);
                    }}
                  >
                    {copy(say("ui.neural.yes"))}
                  </button>
                  <button
                    type="button"
                    className="jv-btn sec"
                    onClick={() => {
                      writeFlag(NEURAL_KEY, false);
                      setNeuralOffer(false);
                    }}
                  >
                    {copy(say("ui.neural.no"))}
                  </button>
                </div>
              </div>
            ) : null}
            {neuralPct !== null ? (
              <p className="jv-prep" role="status" data-testid="jv-neural-progress">
                {copy(say("ui.neural.progress", { pct: neuralPct }))}
              </p>
            ) : null}
            {notice === "mic" ? (
              <div className="jv-notice" role="group" aria-label={copy(say("ui.mic.notice.label"))} data-testid="jv-mic-notice">
                <p>{copy(say("ui.mic.notice"))}</p>
                <div className="jv-acts">
                  <button type="button" className="jv-btn pri" onClick={() => consent(true)}>
                    {copy(say("ui.mic.continue"))}
                  </button>
                  <button type="button" className="jv-btn sec" onClick={() => consent(false)}>
                    {copy(say("ui.mic.notnow"))}
                  </button>
                </div>
              </div>
            ) : null}
            {prep ? (
              <p className="jv-prep" role="status" data-testid="jv-prep">
                {copy(say(prep.ready ? "ui.prep.ready" : "ui.prep.working", { done: prep.done, total: prep.total }))}
              </p>
            ) : null}
            <BrownieHang emotion={faceEmotion}>
            <Composer
              ref={inputRef}
              mode={mode}
              aiOn={converseYes}
              lane={canAnswer}
              unit={session?.attemptSpec?.displayUnit}
              error={error}
              value={draft}
              onChange={onDraft}
              onSubmit={submit}
              voicePick={liveRef.current && readChoice(LIVE_VOICE_KEY) === true && !liveOffer ? { gender, onToggle: () => chooseGender(gender === "female" ? "male" : "female", true) } : null}
              mic={micReady ? { listening, sending, onToggle: toggleMic, paused: talkRef.current && !listening && speaking, lang: micLang, onLang: switchMicLang } : null}
              voiceOff={voiceReady && !voice ? { onTurnOn: () => setVoiceReplies(true) } : null}
            />
            </BrownieHang>
          </div>
        </section>
      </div>
      <PhoneNav onNew={reset} />
      <div className="jv-panels">
        {lesson && showWords ? <WordsPanel solution={lesson.solution} /> : null}
        {learner && showLearner ? (
          <LearnerPanel
            state={learner}
            onForget={() => {
              const fresh = deps.learner.reset();
              learnerRef.current = fresh;
              setLearner(fresh);
            }}
          />
        ) : null}
      </div>
    </main>
  );
}

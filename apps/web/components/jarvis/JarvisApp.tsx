"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { copy } from "@/lib/jarvis/copy";
import { jarvisVoiceEnabled } from "@/lib/flags";
import { currentLocale } from "@/lib/locale";
import { JARVIS_CSS } from "@/lib/jarvis/ui/css";
import { parseAttempt } from "@/lib/jarvis/ui/attempt";
import { buildDragMap } from "@/lib/jarvis/ui/drag";
import { CAPTIONS_KEY, readFlag, TUTOR_ON_KEY, writeFlag } from "@/lib/jarvis/ui/prefs";
import { LessonRunner } from "@/lib/jarvis/ui/runner";
import { Speaker } from "@/lib/jarvis/ui/speech";
import type { JarvisDeps } from "@/lib/jarvis/ui/deps";
import type { ScreenFn } from "@/lib/jarvis/ui/screen";
import type { Choice, FigureView, LearnerState, Lesson, ParsedProblem, Say } from "@/lib/jarvis/types";
import type { Session, SessionEvent } from "@/lib/jarvis/session-types";
import ActionBar, { type BarAction } from "./ActionBar";
import Composer, { type ComposerMode } from "./Composer";
import FigureCanvas from "./FigureCanvas";
import HintBar from "./HintBar";
import LearnerPanel from "./LearnerPanel";
import ToggleBar from "./ToggleBar";
import WordsPanel from "./WordsPanel";
import { BrownieLine, Chips, YouBubble } from "./Thread";

type View =
  | { k: "blank" }
  | { k: "busy" }
  | { k: "message"; say: Say }
  | { k: "missing"; problem: ParsedProblem }
  | { k: "confirm"; problem: ParsedProblem }
  | { k: "choose"; choices: Choice[] }
  | { k: "lesson"; lesson: Lesson };

const say = (key: string, params?: Record<string, string | number>): Say => (params ? { key, params } : { key });

export default function JarvisApp({ deps }: { deps: JarvisDeps }) {
  const [on, setOn] = useState(true);
  const [captions, setCaptions] = useState(true);
  const [voice, setVoice] = useState(false);
  const [voiceReady, setVoiceReady] = useState(false); // read after mount so the first render matches the server
  const [view, setView] = useState<View>({ k: "blank" });
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [learner, setLearner] = useState<LearnerState | null>(null);

  const screenRef = useRef<ScreenFn | null>(null);
  const typedRef = useRef("");
  const runnerRef = useRef<LessonRunner | null>(null);
  const learnerRef = useRef<LearnerState | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const speaker = useMemo(() => new Speaker(typeof window === "undefined" ? undefined : window.speechSynthesis, currentLocale()), []);

  useEffect(() => {
    setOn(readFlag(TUTOR_ON_KEY, true));
    setCaptions(readFlag(CAPTIONS_KEY, true));
    setVoiceReady(jarvisVoiceEnabled() && speaker.available);
    const l = deps.learner.load();
    learnerRef.current = l;
    setLearner(l);
    return () => {
      runnerRef.current?.dispose();
      speaker.stop();
    };
  }, [deps, speaker]);

  const screen = useCallback(async (): Promise<ScreenFn> => {
    if (!screenRef.current) screenRef.current = await deps.loadScreen();
    return screenRef.current;
  }, [deps]);

  function reset() {
    runnerRef.current?.dispose();
    runnerRef.current = null;
    speaker.stop();
    typedRef.current = "";
    setTyped(null);
    setSession(null);
    setError(null);
    setView({ k: "blank" });
  }

  function startLesson(problem: ParsedProblem) {
    let lesson: Lesson;
    try {
      lesson = deps.buildLesson(problem);
    } catch {
      setView({ k: "message", say: say("ui.error.lesson") });
      return;
    }
    runnerRef.current?.dispose();
    const runner = new LessonRunner({
      lesson,
      start: deps.startSession,
      step: deps.step,
      diagnose: deps.diagnose,
      onChange: setSession,
      io: {
        speak: (t) => speaker.say(t),
        learn: (effect) => {
          const next = deps.learner.apply(learnerRef.current ?? deps.learner.load(), effect);
          learnerRef.current = next;
          deps.learner.save(next);
          setLearner(next);
        },
      },
    });
    runnerRef.current = runner;
    setSession(runner.session);
    setError(null);
    setView({ k: "lesson", lesson });
  }

  function afterProblem(problem: ParsedProblem) {
    setError(null);
    setView(problem.missing.length ? { k: "missing", problem } : { k: "confirm", problem });
  }

  async function route(text: string, prefer?: string) {
    setView({ k: "busy" });
    try {
      const r = await deps.route(text, { screen: await screen(), prefer });
      if (r.kind === "solve" && r.problem) afterProblem(r.problem);
      else if (r.kind === "ambiguous" && r.choices?.length) setView({ k: "choose", choices: r.choices });
      else setView({ k: "message", say: r.say ?? say("ui.error.generic") });
    } catch {
      setView({ k: "message", say: say("ui.error.generic") }); // never echoes the typed text
    }
  }

  function submit(text: string) {
    if (view.k === "missing") {
      const m = view.problem.missing[0];
      const value = parseAttempt(text, { unit: m.unit, displayUnit: m.displayUnit, scale: m.scale });
      if (value === null) return setError(copy(say("ui.missing.unreadable")));
      try {
        afterProblem(deps.complete(view.problem, m.key, value));
      } catch {
        setView({ k: "message", say: say("ui.error.generic") });
      }
      return;
    }
    if (view.k === "lesson" && session?.phase === "attempt" && session.attemptSpec) {
      const value = parseAttempt(text, session.attemptSpec);
      if (value === null) {
        setError(copy(say("ui.attempt.unreadable")));
        runnerRef.current?.dispatch({ t: "attempt_unreadable" });
      } else {
        setError(null);
        runnerRef.current?.dispatch({ t: "attempt", value });
      }
      return;
    }
    typedRef.current = text;
    setTyped(text);
    setError(null);
    void route(text);
  }

  const dispatch = (e: SessionEvent) => runnerRef.current?.dispatch(e);

  // ---- what Brownie says and which buttons sit under it (outside a lesson) ----
  let line: Say | null = null;
  let actions: BarAction[] = [];
  let mode: ComposerMode | null = "problem";
  if (view.k === "blank") line = say("ui.hello");
  else if (view.k === "busy") line = say("ui.loading");
  else if (view.k === "message") line = view.say;
  else if (view.k === "missing") {
    line = view.problem.missing[0].label;
    mode = "missing";
  } else if (view.k === "confirm") {
    line = deps.readBack(view.problem);
    mode = null;
    actions = [
      { id: "yes", kind: "primary", label: say("ui.confirm.yes"), onPick: () => startLesson((view as { problem: ParsedProblem }).problem) },
      { id: "no", kind: "secondary", label: say("ui.confirm.no"), onPick: reset },
    ];
  } else if (view.k === "choose") {
    line = say("ui.choose.prompt");
    mode = null;
    actions = view.choices.map((c) => ({ id: c.id, kind: "choice", label: c.label, onPick: () => void route(typedRef.current, c.id) }));
  } else if (view.k === "lesson" && session) {
    line = session.line;
    mode = session.phase === "attempt" && session.attemptSpec ? "attempt" : null;
    // hint and stuck live in the HintBar, so each shows once
    const inHintBar = ["predict", "test", "attempt", "explore"].includes(session.phase);
    actions = session.actions.filter((a) => !(inHintBar && (a.id === "hint" || a.id === "stuck"))).map((a) => ({ id: a.id, kind: a.kind, label: a.label, onPick: () => dispatch(a.event) }));
  }

  // ---- figure ----
  const lesson = view.k === "lesson" ? view.lesson : null;
  const figure = useMemo((): { view: FigureView; map: ReturnType<typeof buildDragMap> } | null => {
    if (!lesson?.figure || !session) return null;
    try {
      return { view: deps.renderFigure(lesson.figure, session.figureState), map: buildDragMap(lesson.figure, session.figureState, deps.renderFigure) };
    } catch {
      return null;
    }
    // the drag map only depends on the spec and the cues, but recomputing it is cheap and keeps it correct
  }, [deps, lesson, session]);

  // Non-lesson lines are spoken here; lesson lines come through the session's speak effects.
  const plainLine = view.k === "lesson" ? null : line ? copy(line) : null;
  useEffect(() => {
    if (plainLine) speaker.say(plainLine);
  }, [plainLine, speaker]);

  // Focus follows the step: the next thing to do gets focus, never the page body.
  const focusKey = `${view.k}:${session?.stepIndex ?? ""}:${session?.phase ?? ""}`;
  useEffect(() => {
    if (!on) return;
    const t = mode ? inputRef.current : actionsRef.current?.querySelector<HTMLElement>("button");
    t?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusKey, on]);

  function toggleOn(next: boolean) {
    setOn(next);
    writeFlag(TUTOR_ON_KEY, next);
    if (!next) {
      runnerRef.current?.dispose();
      speaker.stop();
    }
  }

  const head = (
    <div className="jv-head">
      <div>
        <h1>{copy(say("ui.title"))}</h1>
        <p className="jv-sub">{copy(say("ui.subtitle"))}</p>
      </div>
      <label className="jv-switch">
        <input type="checkbox" className="jv-sw" checked={on} onChange={(e) => toggleOn(e.target.checked)} />
        {copy(say("ui.switch.label"))}
      </label>
    </div>
  );

  if (!on) {
    return (
      <main className="jv jv-off">
        <style>{JARVIS_CSS}</style>
        {head}
        <section className="jv-card" style={{ padding: 14 }} data-testid="jv-off">
          <h2 style={{ margin: "0 0 6px", fontSize: "1.1rem" }}>{copy(say("ui.off.title"))}</h2>
          <p>{copy(say("ui.off.body"))}</p>
          <Link href="/brownie-chat">{copy(say("ui.off.link"))}</Link>
        </section>
      </main>
    );
  }

  const phase = session?.phase;
  const canHelp = view.k === "lesson" && !!phase && ["predict", "test", "attempt", "explore"].includes(phase);
  const drag = lesson?.figure?.drag;
  const readoutsOn = !!session?.figureState.cues.includes("readouts") && !!figure?.view.readouts.length;

  return (
    <main className="jv">
      <style>{JARVIS_CSS}</style>
      {head}
      <ToggleBar
        voiceAvailable={voiceReady}
        voice={voice}
        captions={captions}
        onVoice={() => {
          const next = !voice;
          speaker.set(next);
          setVoice(next);
          if (next && line) speaker.say(copy(line)); // this tap is the gesture browsers need
        }}
        onCaptions={() => {
          setCaptions(!captions);
          writeFlag(CAPTIONS_KEY, !captions);
        }}
        onNew={reset}
      />
      <section className={`jv-card${figure && lesson?.figure && session ? " jv-has-vis" : ""}`} aria-label={copy(say("ui.lesson.region"))}>
        {typed ? <div className="jv-ask"><YouBubble text={typed} /></div> : null}
        <div className="jv-vis">
        {figure && lesson?.figure && session ? (
          <div className="jv-stage">
            <FigureCanvas
              view={figure.view}
              cues={session.figureState.cues}
              zonesLive={session.tapZones}
              onZone={(id) => dispatch({ t: "choose", id })}
              band={session.band}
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
          </div>
        ) : null}
        {readoutsOn && figure ? (
          <dl className="jv-read" aria-label={copy(say("ui.figure.readouts"))}>
            {figure.view.readouts.map((r, i) => (
              <div key={i}>
                <dt>{copy(r.label)}</dt>
                <dd>{copy(r.value)}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        </div>
        <div className="jv-talk">
        <BrownieLine line={line} captions={captions} />
        {view.k === "lesson" && session ? <Chips chips={session.chips} /> : null}
        {view.k === "confirm" && view.problem.notes.length ? (
          <details style={{ margin: "4px 14px" }}>
            <summary>{copy(say("ui.confirm.notes"))}</summary>
            <ul>
              {view.problem.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </details>
        ) : null}
        <ActionBar ref={actionsRef} actions={actions} />
        {canHelp && session ? (
          <HintBar
            showHint={phase === "explore" && !session.won}
            hintsUsed={session.hintsUsed}
            onHint={() => dispatch({ t: "hint" })}
            onStuck={() => dispatch({ t: "stuck" })}
            videoOffered={session.videoOffered}
          />
        ) : null}
        {mode ? <Composer ref={inputRef} mode={mode} unit={session?.attemptSpec?.displayUnit} error={error} lang={currentLocale()} onSubmit={submit} /> : null}
        </div>
      </section>
      <div className="jv-panels">
      {lesson ? <WordsPanel solution={lesson.solution} /> : null}
      {learner ? (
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

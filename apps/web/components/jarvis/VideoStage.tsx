"use client";

import { useRef, useState } from "react";
import { copy } from "@/lib/jarvis/copy";

const SPEEDS = [1, 1.5, 2] as const;
const clock = (s: number): string => {
  const t = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

/** A page the video engine made, shown in the frame (its static story page needs scripts and its own storage, so the sandbox allows both and nothing more). */
export interface VideoEmbed {
  src: string;
  title: string;
}

/**
 * The video in the panel: one responsive 16:9 frame with three states.
 *  - EMPTY (today, for every topic): "No video for this topic yet" and one line of help. The controls are shown switched off, so it never looks broken.
 *  - LOADING: a spinner and "Getting the video ready".
 *  - PLAYING: a video file with play, a seek bar, the time and a speed; or an iframe (`embed`) for a page the engine made.
 * Nothing in the app sets `loading` or `embed` yet: the video address is still `null`, so the empty state shows. They exist for the
 * layout checks and the /dev/video fixture. (The engine and this app meet only through its static package, so the address is handed in;
 * nothing here makes a video.)
 */
export default function VideoStage({ src, loading = false, embed }: { src?: string | null; loading?: boolean; embed?: VideoEmbed | null }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [rate, setRate] = useState<(typeof SPEEDS)[number]>(1);
  const ready = !!src && !loading;

  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play();
    else v.pause();
  };
  const cycle = () => {
    const next = SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length]!;
    setRate(next);
    if (video.current) video.current.playbackRate = next;
  };

  return (
    <div className="jv-video" data-testid="jv-video" data-state={embed ? "playing" : loading ? "loading" : ready ? "playing" : "empty"}>
      <div className="jv-video-frame">
        {embed ? (
          <iframe src={embed.src} title={embed.title} sandbox="allow-scripts allow-same-origin" loading="lazy" allowFullScreen />
        ) : loading ? (
          <div className="jv-video-loading" role="status">
            <span className="jv-video-spin" aria-hidden="true" />
            {copy({ key: "ui.stage.video.loading" })}
          </div>
        ) : ready ? (
          <video
            ref={video}
            src={src ?? undefined}
            playsInline
            preload="metadata"
            aria-label={copy({ key: "ui.stage.video.frame" })}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
          />
        ) : (
          <div className="jv-video-empty">
            <span className="jv-video-ic" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="5" width="14" height="14" rx="3" />
                <path d="M17 10l4-2v8l-4-2" />
              </svg>
            </span>
            <h2>{copy({ key: "ui.stage.video.empty" })}</h2>
            <span>{copy({ key: "ui.stage.video.emptyhint" })}</span>
          </div>
        )}
      </div>
      {embed ? null : (
        <div className="jv-video-bar">
          <button type="button" className="jv-vb-play" onClick={toggle} disabled={!ready}>
            {copy({ key: playing ? "ui.video.pause" : "ui.video.play" })}
          </button>
          <input
            type="range"
            className="jv-vb-seek"
            min={0}
            max={dur || 1}
            step={0.1}
            value={Math.min(time, dur || 1)}
            disabled={!ready}
            aria-label={copy({ key: "ui.video.seek" })}
            onChange={(e) => {
              const t = Number(e.target.value);
              setTime(t);
              if (video.current) video.current.currentTime = t;
            }}
          />
          <span className="jv-vb-time">
            {clock(time)} / {clock(dur)}
          </span>
          <button type="button" className="jv-vb-speed" onClick={cycle} disabled={!ready} aria-label={copy({ key: "ui.video.speed" })}>
            {rate}×
          </button>
        </div>
      )}
    </div>
  );
}

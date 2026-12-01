"use client";

import { useRef, useState } from "react";
import { copy } from "@/lib/jarvis/copy";

const SPEEDS = [1, 1.5, 2] as const;
const clock = (s: number): string => {
  const t = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};

/**
 * The video in the stage. When the video engine has made a video for the topic, it plays here with play, a seek bar, the time and a speed.
 * Until then the stage says plainly that there is none yet, and the same controls are shown switched off, so it never looks broken.
 * (The engine and this app meet only through its static package, so the video address is handed in; nothing here makes a video.)
 */
export default function VideoStage({ src }: { src?: string | null }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [rate, setRate] = useState<(typeof SPEEDS)[number]>(1);
  const ready = !!src;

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
    <div className="jv-video" data-testid="jv-video">
      <div className="jv-video-frame">
        {ready ? (
          <video
            ref={video}
            src={src ?? undefined}
            playsInline
            preload="metadata"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => setDur(e.currentTarget.duration)}
          />
        ) : (
          <div className="jv-video-empty">
            <strong>{copy({ key: "ui.stage.video.empty" })}</strong>
            <span>{copy({ key: "ui.stage.video.emptyhint" })}</span>
          </div>
        )}
      </div>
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
    </div>
  );
}

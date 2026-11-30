"use client";

import type { Emotion } from "@/lib/jarvis/ui/emotion";

/**
 * Brownie's face: just two eyes and a mouth that glow, no body. They change with what Brownie is doing (see ui/emotion.ts):
 * wide and ringed when listening, looking up when thinking, a moving mouth when talking, arcs when happy, and so on. Our own design.
 * Colours are CSS variables, so each learner can get their own look later: set --av-eye on any ancestor.
 */
const EYE_L = 40;
const EYE_R = 80;
const EY = 34;

function Eyes({ emotion }: { emotion: Emotion }) {
  const arc = (cx: number, up: boolean) => (up ? `M${cx - 9} ${EY + 4} Q${cx} ${EY - 10} ${cx + 9} ${EY + 4}` : `M${cx - 9} ${EY - 2} Q${cx} ${EY + 8} ${cx + 9} ${EY - 2}`);
  switch (emotion) {
    case "happy":
    case "proud":
      return (
        <>
          <path className="av-line" d={arc(EYE_L, true)} />
          <path className="av-line" d={arc(EYE_R, true)} />
        </>
      );
    case "sleepy":
      return (
        <>
          <path className="av-line" d={arc(EYE_L, false)} />
          <path className="av-line" d={arc(EYE_R, false)} />
        </>
      );
    case "surprised":
      return (
        <>
          <ellipse className="av-eye" cx={EYE_L} cy={EY} rx="9" ry="12" />
          <ellipse className="av-eye" cx={EYE_R} cy={EY} rx="9" ry="12" />
        </>
      );
    case "listening":
      return (
        <>
          <ellipse className="av-eye av-ring" cx={EYE_L} cy={EY} rx="8" ry="11.5" />
          <ellipse className="av-eye av-ring" cx={EYE_R} cy={EY} rx="8" ry="11.5" />
        </>
      );
    case "thinking":
      return (
        <>
          <ellipse className="av-eye" cx={EYE_L + 4} cy={EY - 4} rx="6" ry="8" />
          <ellipse className="av-eye" cx={EYE_R + 4} cy={EY - 4} rx="6" ry="8" />
        </>
      );
    case "curious":
      return (
        <>
          <ellipse className="av-eye" cx={EYE_L} cy={EY} rx="7" ry="10" />
          <ellipse className="av-eye" cx={EYE_R} cy={EY + 1} rx="7" ry="7" />
          <path className="av-line" d={`M${EYE_R - 9} ${EY - 14} Q${EYE_R} ${EY - 21} ${EYE_R + 9} ${EY - 14}`} />
        </>
      );
    case "oops":
      return (
        <>
          <ellipse className="av-eye" cx={EYE_L} cy={EY + 1} rx="6.5" ry="9" />
          <ellipse className="av-eye" cx={EYE_R} cy={EY + 1} rx="6.5" ry="9" />
          <path className="av-line" d={`M${EYE_L - 8} ${EY - 11} L${EYE_L + 7} ${EY - 16}`} />
          <path className="av-line" d={`M${EYE_R - 7} ${EY - 16} L${EYE_R + 8} ${EY - 11}`} />
        </>
      );
    default:
      return (
        <>
          <ellipse className="av-eye" cx={EYE_L} cy={EY} rx="7" ry="10" />
          <ellipse className="av-eye" cx={EYE_R} cy={EY} rx="7" ry="10" />
        </>
      );
  }
}

function Mouth({ emotion }: { emotion: Emotion }) {
  switch (emotion) {
    case "happy":
      return <path className="av-line" d="M46 56 Q60 70 74 56" />;
    case "proud":
      return <path className="av-fill" d="M44 55 Q60 80 76 55 Q60 60 44 55 Z" />;
    case "speaking":
      return <ellipse className="av-fill av-talk" cx="60" cy="61" rx="9" ry="5" />;
    case "surprised":
      return <ellipse className="av-fill" cx="60" cy="62" rx="5.5" ry="7" />;
    case "listening":
      return <path className="av-line" d="M52 60 Q60 64 68 60" />;
    case "thinking":
      return <path className="av-line" d="M52 62 L66 59" />;
    case "curious":
      return <path className="av-line" d="M50 61 Q58 66 70 58" />;
    case "sleepy":
      return <path className="av-line" d="M53 61 Q60 63 67 61" />;
    case "oops":
      return <path className="av-line" d="M50 64 Q60 56 70 64" />;
    default:
      return <path className="av-line" d="M49 58 Q60 67 71 58" />;
  }
}

export default function BrownieFace({ emotion = "neutral", wave = false }: { emotion?: Emotion; wave?: boolean }) {
  return (
    <div className={`jv-avatar face e-${emotion}${wave ? " hello" : ""}`} data-emotion={emotion} aria-hidden="true">
      <svg viewBox="0 0 120 80" focusable="false">
        <g className="av-eyes">
          <Eyes emotion={emotion} />
        </g>
        <Mouth emotion={emotion} />
        {emotion === "thinking" ? (
          <g className="av-dots">
            <circle cx="96" cy="14" r="2.4" />
            <circle cx="104" cy="9" r="3" />
            <circle cx="113" cy="5" r="3.6" />
          </g>
        ) : null}
        {emotion === "sleepy" ? <text className="av-z" x="92" y="16">z</text> : null}
      </svg>
    </div>
  );
}

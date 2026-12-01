"use client";

import type { Emotion } from "@/lib/jarvis/ui/emotion";

/**
 * Brownie: a small ghost, our own drawing (a leaning dome and an uneven three-scallop hem, not traced from any existing logo), with two eyes
 * and a mouth. The face changes with what Brownie is doing (see ui/emotion.ts): wide and ringed when listening, looking up when thinking,
 * a moving mouth when talking, arcs when happy, closed arcs when sleepy, a frown and a sweat of worry when it slips. The task shows in the
 * face and in one small prop beside the head (thinking dots, a sleepy z).
 * Colours are CSS variables, so the body and the face follow the light or dark theme and each learner can get their own look later:
 * set --av-body and --av-eye on any ancestor.
 */
const BODY = "M22 74 C22 38 44 12 70 12 C96 12 112 36 112 64 L112 128 Q110 148 96 146 Q86 144 84 134 Q82 148 70 148 Q58 148 56 136 Q52 150 40 148 Q26 146 24 128 Q22 108 22 74 Z";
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

export default function BrownieFace({ emotion = "neutral", wave = false, layer = "all" }: { emotion?: Emotion; wave?: boolean; layer?: "all" | "back" | "front" | "mini" }) {
  return (
    <div className={`jv-avatar face e-${emotion}${wave ? " hello" : ""}${layer === "all" ? "" : ` ${layer}`}`} data-emotion={emotion} aria-hidden="true">
      <svg viewBox={layer === "mini" ? "14 6 104 112" : "0 0 132 200"} focusable="false">
        {layer === "front" ? (
          <>
            <circle className="av-hand" cx="16" cy="101" r="8.5" />
            <circle className="av-hand" cx="116" cy="101" r="8.5" />
          </>
        ) : null}
        {layer !== "front" ? (
          <>
        <g className="av-legs" style={layer === "mini" ? { display: "none" } : undefined}>
          <path className="av-leg" d="M48 138 L48 184" />
          <path className="av-leg" d="M84 138 L84 184" />
          <ellipse className="av-foot" cx="45" cy="188" rx="10" ry="5" />
          <ellipse className="av-foot" cx="87" cy="188" rx="10" ry="5" />
        </g>
        <path className="av-body" d={BODY} />
        {layer === "all" ? (
          <>
            <circle className="av-hand" cx="18" cy="104" r="8" />
            <circle className="av-hand" cx="114" cy="104" r="8" />
          </>
        ) : null}
        <path className="av-shine" d="M36 56 C40 40 50 30 62 26" />
        <g transform="translate(7 34)">
          <g className="av-eyes">
            <Eyes emotion={emotion} />
          </g>
          <Mouth emotion={emotion} />
        </g>
        {emotion === "thinking" ? (
          <g className="av-dots">
            <circle cx="112" cy="26" r="2.4" />
            <circle cx="120" cy="17" r="3" />
            <circle cx="128" cy="6" r="3.6" />
          </g>
        ) : null}
        {emotion === "sleepy" ? <text className="av-z" x="108" y="22">z</text> : null}
          </>
        ) : null}
      </svg>
    </div>
  );
}

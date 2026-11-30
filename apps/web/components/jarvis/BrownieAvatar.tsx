"use client";

/**
 * Brownie's face. Every colour comes from a CSS variable so each learner can get their own look later:
 * pass a `look` (or set --av-* on any ancestor). Defaults use the app's colour tokens, so light and dark both work.
 */
export interface AvatarLook {
  skin?: string;
  hair?: string;
  glow?: string;
  eye?: string;
}

export default function BrownieAvatar({ look, speaking = false, peek = false }: { look?: AvatarLook; speaking?: boolean; peek?: boolean }) {
  const style = {
    ...(look?.skin ? { "--av-skin": look.skin } : null),
    ...(look?.hair ? { "--av-hair": look.hair } : null),
    ...(look?.glow ? { "--av-glow": look.glow } : null),
    ...(look?.eye ? { "--av-eye": look.eye } : null),
  } as React.CSSProperties;
  return (
    <div className={`jv-avatar${peek ? " peek" : ""}${speaking ? " talking" : ""}`} style={style} aria-hidden="true">
      <svg viewBox="0 0 120 96" focusable="false">
        {/* hair: soft cloud of curls behind the face */}
        <g className="av-hair">
          <circle cx="60" cy="30" r="24" />
          <circle cx="36" cy="40" r="17" />
          <circle cx="84" cy="40" r="17" />
          <circle cx="44" cy="22" r="15" />
          <circle cx="76" cy="22" r="15" />
          <circle cx="26" cy="56" r="12" />
          <circle cx="94" cy="56" r="12" />
        </g>
        {/* face */}
        <ellipse className="av-skin" cx="60" cy="56" rx="31" ry="30" />
        {/* eyes */}
        <g className="av-eyes">
          <ellipse className="av-white" cx="47" cy="54" rx="10" ry="11" />
          <ellipse className="av-white" cx="73" cy="54" rx="10" ry="11" />
          <circle className="av-pupil" cx="48" cy="56" r="6" />
          <circle className="av-pupil" cx="72" cy="56" r="6" />
          <circle className="av-spark" cx="50" cy="53" r="2.2" />
          <circle className="av-spark" cx="74" cy="53" r="2.2" />
        </g>
        {/* mouth */}
        <path className="av-mouth" d="M52 77 Q60 84 68 77" />
        {/* hands, resting on the card */}
        <ellipse className="av-skin av-hand" cx="22" cy="92" rx="9" ry="6" />
        <ellipse className="av-skin av-hand" cx="98" cy="92" rx="9" ry="6" />
      </svg>
    </div>
  );
}

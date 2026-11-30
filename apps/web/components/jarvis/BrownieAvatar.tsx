"use client";

/**
 * Brownie: a small chocolate-brownie character (our own design). It sits behind the top edge of the card with its top showing.
 * Every colour is a CSS variable so each learner can get their own look later: pass a `look`, or set --av-* on any ancestor.
 */
export interface AvatarLook {
  body?: string;
  glaze?: string;
  accent?: string;
  eye?: string;
}

export default function BrownieAvatar({ look, speaking = false, wave = false }: { look?: AvatarLook; speaking?: boolean; wave?: boolean }) {
  const style = {
    ...(look?.body ? { "--av-body": look.body } : null),
    ...(look?.glaze ? { "--av-glaze": look.glaze } : null),
    ...(look?.accent ? { "--av-accent": look.accent } : null),
    ...(look?.eye ? { "--av-eye": look.eye } : null),
  } as React.CSSProperties;
  return (
    <div className={`jv-avatar${speaking ? " talking" : ""}${wave ? " waving" : ""}`} style={style} aria-hidden="true">
      <svg viewBox="0 0 120 92" focusable="false">
        {/* a little spark that bobs above the head */}
        <path className="av-spark" d="M60 2 L63 10 L71 13 L63 16 L60 24 L57 16 L49 13 L57 10 Z" />
        {/* a little arm that waves hello */}
        <g className="av-arm">
          <rect className="av-body" x="104" y="48" width="11" height="34" rx="5.5" />
          <circle className="av-body" cx="109.5" cy="46" r="8" />
        </g>
        {/* the brownie: a soft square with a glossy glaze on top */}
        <rect className="av-body" x="10" y="26" width="100" height="70" rx="24" />
        <path className="av-glaze" d="M10 50 V50 Q10 26 34 26 H86 Q110 26 110 50 V52 Q104 58 98 52 Q92 46 86 54 Q80 62 72 53 Q64 46 56 55 Q48 63 40 53 Q32 46 24 54 Q17 59 10 52 Z" />
        {/* sprinkles */}
        <rect className="av-sp a" x="30" y="34" width="9" height="4" rx="2" transform="rotate(-28 34 36)" />
        <rect className="av-sp b" x="56" y="31" width="9" height="4" rx="2" transform="rotate(14 60 33)" />
        <rect className="av-sp c" x="84" y="35" width="9" height="4" rx="2" transform="rotate(-12 88 37)" />
        {/* face */}
        <g className="av-eyes">
          <ellipse className="av-eye" cx="44" cy="70" rx="6" ry="8" />
          <ellipse className="av-eye" cx="76" cy="70" rx="6" ry="8" />
          <circle className="av-shine" cx="46" cy="66.5" r="2.2" />
          <circle className="av-shine" cx="78" cy="66.5" r="2.2" />
        </g>
        <ellipse className="av-cheek" cx="32" cy="80" rx="6" ry="3.5" />
        <ellipse className="av-cheek" cx="88" cy="80" rx="6" ry="3.5" />
        <path className="av-mouth" d="M54 80 Q60 86 66 80" />
      </svg>
    </div>
  );
}

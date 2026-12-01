/**
 * The "Bit Blue" look for the tutor screen: the retro look of the Flow and Character boards (flat windows with 1px ink borders, a small inset bevel, a soft lift, pixel-font labels) in a light
 * and a dark form, from the owner-chosen design mock. It is a layer on top of JARVIS_CSS and only touches `.jv` (the tutor screen) and the
 * page ground behind it, so the shared tokens and every other page stay as they are. It redefines the same colour variables the tutor
 * already reads, so figures and 3D keep their own role colours. The pixel font for labels (Silkscreen, OFL) is self-hosted in public/fonts and falls back to the app's mono stack, so nothing
 * is fetched from another host.
 */
export interface BitTheme {
  ground: string; // the page behind the window
  surface: string;
  surface2: string;
  ink: string;
  muted: string;
  bar: string; // the title bar
  barText: string;
  accent: string; // buttons and accent text
  accentText: string; // the label on an accent button
  soft: string;
  edge: string; // window and button borders
  lift: string;
  hair: string; // hairlines between sections
  bevel: string; // a filled button
  bevelLight: string; // a plain button or card
  ghost: string; // Brownie's body
  ghostInk: string; // its eyes and mouth
}

export const BIT_BLUE: { light: BitTheme; dark: BitTheme } = {
  light: { ground: "#F0F0F0", surface: "#FFFFFF", surface2: "#DDE5EF", ink: "#12161D", muted: "#4F5A6B", bar: "#0067C0", barText: "#FFFFFF", accent: "#0067C0", accentText: "#FFFFFF", soft: "#CFE0F7", edge: "#12161D", lift: "0 10px 30px rgba(18,22,29,.12)", hair: "rgba(18,22,29,.1)", bevel: "inset 0 1px 0 rgba(255,255,255,.35),0 1px 0 rgba(18,22,29,.4)", bevelLight: "inset 0 1px 0 rgba(255,255,255,.9),0 1px 0 rgba(18,22,29,.25)", ghost: "#A8C5F0", ghostInk: "#12161D" },
  dark: { ground: "#0E1116", surface: "#141A23", surface2: "#1A2331", ink: "#F0F0F0", muted: "#9AA6B8", bar: "#0A6CCC", barText: "#FFFFFF", accent: "#6CB8FF", accentText: "#0B1220", soft: "#1F4C86", edge: "#F0F0F0", lift: "0 10px 30px rgba(0,0,0,.5)", hair: "rgba(240,240,240,.1)", bevel: "inset 0 1px 0 rgba(255,255,255,.35),0 1px 0 rgba(240,240,240,.4)", bevelLight: "inset 0 1px 0 rgba(255,255,255,.08),0 1px 0 rgba(240,240,240,.25)", ghost: "#8CC8FF", ghostInk: "#0E1116" },
};

const vars = (t: BitTheme): string =>
  `--bb-ground:${t.ground};--bb-bar:${t.bar};--bb-bar-fg:${t.barText};--bb-edge:${t.edge};--bb-lift:${t.lift};--bb-hair:${t.hair};--bb-bevel:${t.bevel};--bb-bevel-light:${t.bevelLight};--bb-ghost:${t.ghost};--bb-ghost-ink:${t.ghostInk};` +
  `--c-bg:${t.ground};--c-surface:${t.surface};--c-surface-2:${t.surface2};--c-card-solid:${t.surface};--c-popover:${t.surface};` +
  `--c-text:${t.ink};--c-muted:${t.muted};--c-line:${t.edge};--c-input-line:${t.muted};` +
  `--c-accent:${t.accent};--c-accent-fg:${t.accentText};--c-accent-ink:${t.accent};--c-accent-soft:${t.soft};--c-focus:${t.accent};`;

export const BITBLUE_CSS = `
.jv{${vars(BIT_BLUE.light)}}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) .jv{${vars(BIT_BLUE.dark)}}}
:root[data-theme="dark"] .jv{${vars(BIT_BLUE.dark)}}
body:has(.jv){background:${BIT_BLUE.light.ground};background-image:none}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]) body:has(.jv){background:${BIT_BLUE.dark.ground};background-image:none}}
:root[data-theme="dark"] body:has(.jv){background:${BIT_BLUE.dark.ground};background-image:none}
.jv .jv-head{background:transparent;color:var(--c-text);border:0;border-bottom:1px solid var(--bb-hair);border-radius:0;padding:0 0 10px;box-shadow:none}
.jv .jv-head h1{font-family:var(--ff-label);font-size:.78rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--c-accent)}
.jv .jv-head .jv-more{border-radius:8px;border:1px solid var(--bb-edge);background:var(--c-surface);color:var(--c-accent);box-shadow:var(--bb-bevel-light)}
.jv .jv-btn.jv-btn{border-radius:8px;border:1px solid var(--bb-edge);box-shadow:var(--bb-bevel-light)}
.jv .jv-btn.jv-btn.pri{background:var(--c-accent);color:var(--c-accent-fg);box-shadow:var(--bb-bevel)}
.jv .jv-btn.jv-btn:active{transform:translateY(1px);box-shadow:none}
.jv .jv-skip.jv-skip{border-radius:8px;border:1px solid var(--bb-edge);box-shadow:var(--bb-bevel-light)}
.jv .jv-card.jv-card,.jv .jv-starter.jv-starter,.jv-card,.jv details{border:1px solid var(--bb-edge);border-radius:10px;box-shadow:var(--bb-bevel-light)}
.jv .jv-card.jv-card:hover,.jv .jv-starter.jv-starter:hover{border-color:var(--bb-edge);box-shadow:var(--bb-bevel-light),0 0 0 2px var(--c-accent)}
.jv .jv-panel{border:1px solid var(--bb-edge);border-radius:10px;box-shadow:var(--bb-lift)}
.jv .jv-board{border:1px solid var(--bb-edge);border-radius:10px;overflow:hidden;box-shadow:var(--bb-lift);background:var(--c-surface)}
.jv .jv-board:not(:has(.jv-board-bar))::before{content:"";display:block;height:28px;background-color:var(--bb-bar);border-bottom:1px solid var(--bb-edge);background-image:linear-gradient(var(--bb-bar-fg),var(--bb-bar-fg)),linear-gradient(var(--bb-bar-fg),var(--bb-bar-fg)),linear-gradient(var(--bb-bar-fg),var(--bb-bar-fg));background-repeat:no-repeat;background-size:10px 10px,10px 10px,10px 10px;background-position:right 10px center,right 28px center,right 46px center;opacity:1}
.jv .jv-board-bar{display:flex;align-items:center;gap:10px;min-height:44px;padding:0 14px;background:var(--bb-bar);color:var(--bb-bar-fg);border-bottom:1px solid var(--bb-edge)}
.jv .jv-board-name{font-family:var(--ff-label);font-weight:700;font-size:.8rem;letter-spacing:.04em;text-transform:uppercase}
.jv .jv-board-live{font-family:var(--ff-display,ui-monospace,Consolas,monospace);font-size:.72rem;opacity:.92}
@media (min-width:960px){.jv .jv-layout.jv-has-vis{grid-template-columns:minmax(0,1fr) minmax(0,1.2fr)}.jv .jv-layout.jv-has-vis .jv-chat{order:1}.jv .jv-layout.jv-has-vis .jv-vis{order:2}}
.jv .jv-avatar{--av-body:var(--bb-ghost);--av-eye:var(--bb-ghost-ink)}
.jv .jv-avatar svg{filter:drop-shadow(0 6px 10px color-mix(in srgb,var(--bb-ghost) 45%,transparent))}
.jv .jv-read div,.jv details h3,.jv summary{font-family:var(--ff-label)}
.jv textarea,.jv input[type="text"]{border:1px solid var(--bb-edge);border-radius:8px;background:var(--c-surface);color:var(--c-text)}
.jv{--ff-label:"Silkscreen",var(--ff-display,ui-monospace,Consolas,monospace)}
@media (prefers-reduced-motion:reduce){.jv .jv-btn.jv-btn:active{transform:none}}
`;

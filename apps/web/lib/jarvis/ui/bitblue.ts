/**
 * The "Bit Blue" look for the tutor screen: the retro look of the Flow and Character boards (flat windows with 1px ink borders, a small inset bevel, a soft lift, pixel-font labels) in a light
 * and a dark form, from the owner-chosen design mock. Light is the default; dark is used only when the person picks it. It is a layer on top of JARVIS_CSS and only touches `.jv` (the tutor screen) and the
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
  dot: string; // the dotted grid behind the chat
  bub: string; // Brownie's speech bubble
  bubYou: string; // the learner's speech bubble
  bubEdge: string; // the bubble outline
  bubInk: string; // text on the bubbles
  bubShadow: string; // the hard offset shadow of bubbles, boxes and buttons
  chipMix: string; // how much of a box's own colour its outline keeps (none in light, where the outline is ink)
  chipLine: string; // what that outline is mixed with
  chips: readonly string[]; // pastel fills for the subject and card boxes, in order
  chipInk: string; // text on those fills
}

export const BIT_BLUE: { light: BitTheme; dark: BitTheme } = {
  light: { ground: "#F0F0F0", surface: "#FFFFFF", surface2: "#DDE5EF", ink: "#12161D", muted: "#4F5A6B", bar: "#0067C0", barText: "#FFFFFF", accent: "#0067C0", accentText: "#FFFFFF", soft: "#CFE0F7", edge: "#12161D", lift: "0 10px 30px rgba(18,22,29,.12)", hair: "rgba(18,22,29,.1)", bevel: "inset 0 1px 0 rgba(255,255,255,.35),0 1px 0 rgba(18,22,29,.4)", bevelLight: "inset 0 1px 0 rgba(255,255,255,.9),0 1px 0 rgba(18,22,29,.25)", ghost: "#A8C5F0", ghostInk: "#12161D", dot: "rgba(18,22,29,.17)", bub: "#FFE2CC", bubYou: "#E3DEFF", bubEdge: "#12161D", bubInk: "#12161D", bubShadow: "#12161D", chipMix: "0%", chipLine: "#12161D", chips: ["#FFE9A8", "#BFE0FF", "#BDEFD2", "#FFC9D6", "#D9CCFF"], chipInk: "#12161D" },
  dark: { ground: "#0E1116", surface: "#141A23", surface2: "#1A2331", ink: "#F0F0F0", muted: "#9AA6B8", bar: "#4C9DFF", barText: "#0B1220", accent: "#6CB8FF", accentText: "#0B1220", soft: "#1F4C86", edge: "#F0F0F0", lift: "0 10px 30px rgba(0,0,0,.5)", hair: "rgba(240,240,240,.1)", bevel: "inset 0 1px 0 rgba(255,255,255,.35),0 1px 0 rgba(240,240,240,.4)", bevelLight: "inset 0 1px 0 rgba(255,255,255,.08),0 1px 0 rgba(240,240,240,.25)", ghost: "#8CC8FF", ghostInk: "#0E1116", dot: "rgba(240,240,240,.14)", bub: "#5B3F2D", bubYou: "#2C3A66", bubEdge: "#F2C79A", bubInk: "#FFF3E6", bubShadow: "rgba(0,0,0,.55)", chipMix: "55%", chipLine: "#FFFFFF", chips: ["#5A4A18", "#1F4C86", "#17543B", "#7A2F4B", "#4B3B86"], chipInk: "#F0F0F0" },
};

const vars = (t: BitTheme): string =>
  `--bb-ground:${t.ground};--bb-bar:${t.bar};--bb-bar-fg:${t.barText};--bb-edge:${t.edge};--bb-lift:${t.lift};--bb-hair:${t.hair};--bb-bevel:${t.bevel};--bb-bevel-light:${t.bevelLight};--bb-ghost:${t.ghost};--bb-ghost-ink:${t.ghostInk};--bb-dot:${t.dot};--bb-bub:${t.bub};--bb-bub-you:${t.bubYou};--bb-bub-edge:${t.bubEdge};--bb-bub-ink:${t.bubInk};--bb-bub-shadow:${t.bubShadow};--bb-chip-mix:${t.chipMix};--bb-chip-line:${t.chipLine};--bb-chip-shadow:${t.bubShadow};--bb-chip-ink:${t.chipInk};${t.chips.map((c, i) => `--bb-chip-${i}:${c};`).join("")}` +
  `--c-bg:${t.ground};--c-surface:${t.surface};--c-surface-2:${t.surface2};--c-card-solid:${t.surface};--c-popover:${t.surface};` +
  `--c-text:${t.ink};--c-muted:${t.muted};--c-line:${t.edge};--c-input-line:${t.muted};` +
  `--c-accent:${t.accent};--c-accent-fg:${t.accentText};--c-accent-ink:${t.accent};--c-accent-soft:${t.soft};--c-focus:${t.accent};`;

// The last block below is the refinement pass: one reading font (--ff-read), one button scale (--ctl, --ctl-sm), one 4/8 px rhythm (--sp-*).
export const BITBLUE_CSS = `
.jv{${vars(BIT_BLUE.light)}--ff-body:"Space Grotesk",system-ui,"Segoe UI",sans-serif;--ff-display:"Space Mono",ui-monospace,Consolas,monospace;--ff-read:"Geist",system-ui,"Segoe UI","Nirmala UI","Noto Sans Devanagari",sans-serif;font-family:var(--ff-body)}
:root[data-theme="dark"] .jv{${vars(BIT_BLUE.dark)}}
body:has(.jv){background:${BIT_BLUE.light.ground};background-image:none}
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
.jv .jv-avatar{--av-body:var(--bb-ghost);--av-eye:var(--bb-ghost-ink)}
.jv .jv-avatar svg{filter:none;image-rendering:pixelated}
.jv .jv-avatar .av-hand{stroke:none}
.jv .jv-avatar .av-hand rect{fill:var(--bb-edge,#14171F)}
.jv .jv-read div,.jv details h3,.jv summary{font-family:var(--ff-label)}
.jv textarea,.jv input[type="text"]{border:1px solid var(--bb-edge);border-radius:8px;background:var(--c-surface);color:var(--c-text)}
.jv{--ff-label:"Silkscreen",var(--ff-display,ui-monospace,Consolas,monospace)}

.jv .jv-chat{background-image:radial-gradient(circle,var(--bb-dot) 1.3px,transparent 1.8px);background-size:34px 34px;background-position:17px 17px}
.jv .jv-rail{display:none}
.jv .jv-top{display:grid;gap:10px;padding-top:12px;width:100%;max-width:640px;margin-left:0;margin-right:auto}
.jv .jv-tabs{display:flex;gap:6px}
.jv .jv-unchecked{display:inline-flex;align-items:center;gap:6px;padding-bottom:9px;font-family:var(--ff-display,ui-monospace,Consolas,monospace);font-size:.72rem;color:var(--c-muted)}
.jv .jv-unchecked i{width:7px;height:7px;border-radius:50%;background:#E0A800}
.jv .jv-tags{margin:4px 0 0;font-family:var(--ff-display,ui-monospace,Consolas,monospace);font-size:.72rem;color:var(--c-muted)}
.jv .jv-track{margin:0;gap:3px;align-items:center}
.jv .jv-track li{flex:none;flex-direction:row;align-items:center;gap:8px}
.jv .jv-track i{width:22px;height:8px;border-radius:0;border:1px solid var(--bb-edge);background:transparent}
.jv .jv-track li.done i,.jv .jv-track li.now i{background:var(--c-accent)}
.jv .jv-track span{display:none}
.jv .jv-track li.now span{display:inline;font-family:var(--ff-label);font-size:.62rem;text-transform:uppercase;color:var(--c-muted)}
.jv .jv-card2 .jv-herotext,.jv .jv-card2 .jv-line,.jv .jv-msg.old .jv-line,.jv .jv-msg.old{color:var(--bb-bub-ink)}
.jv .jv-card2{flex:1}
.jv .jv-msg.old{align-self:flex-start;max-width:min(88%,40rem);margin-bottom:4px}
.jv .jv-chat .jv-thread{padding-bottom:34px}
.jv .jv-hero{position:relative;display:flex;align-items:flex-end;gap:10px;margin-top:0;max-width:min(94%,40rem)}
.jv .jv-thread>*{flex-shrink:0}
.jv .jv-avatar.mini{position:static;flex:none;width:40px;height:34px;margin-bottom:2px;filter:none}
.jv .jv-avatar.mini svg{filter:none}
.jv .jv-card2,.jv .jv-msg.old{position:relative;background:var(--bb-bub);border:2px solid var(--bb-bub-edge);border-radius:14px;box-shadow:3px 3px 0 var(--bb-bub-shadow);padding:10px 14px;color:var(--bb-bub-ink);font-size:.92rem;min-height:0}
.jv .jv-bub.you{position:relative;background:var(--bb-bub-you);border:2px solid var(--bb-bub-edge);border-radius:14px;box-shadow:3px 3px 0 var(--bb-bub-shadow);padding:10px 14px;font-size:.92rem;font-weight:500;color:var(--bb-bub-ink);margin-bottom:6px}
.jv .jv-notebook{margin:14px 0 0;padding:12px 14px;border:2px solid var(--bb-chip-line);border-radius:10px;background:color-mix(in srgb,var(--bb-chip-1) 22%,transparent)}
.jv .jv-notebook h3{margin:0 0 4px;font-size:1rem}
.jv .jv-notebook p{margin:0 0 8px;font-size:.85rem;opacity:.85}
.jv .jv-notebook .jv-notes{margin:0 0 10px;display:grid;gap:6px}
.jv .jv-notebook .jv-note span{opacity:1;margin:0;color:inherit;font-size:.95rem;font-weight:600}
.jv .jv-notebook .jv-note{display:flex;gap:10px;align-items:center;justify-content:space-between}
.jv .jv-quick .jv-btn.jv-btn:nth-child(5n+1),.jv .jv-cards li:nth-child(5n+1) .jv-card.jv-card{background:var(--bb-chip-0);color:var(--bb-chip-ink);border:2px solid color-mix(in srgb,var(--bb-chip-0) var(--bb-chip-mix),var(--bb-chip-line));box-shadow:3px 3px 0 var(--bb-chip-shadow)}
.jv .jv-quick .jv-btn.jv-btn:nth-child(5n+2),.jv .jv-cards li:nth-child(5n+2) .jv-card.jv-card{background:var(--bb-chip-1);color:var(--bb-chip-ink);border:2px solid color-mix(in srgb,var(--bb-chip-1) var(--bb-chip-mix),var(--bb-chip-line));box-shadow:3px 3px 0 var(--bb-chip-shadow)}
.jv .jv-quick .jv-btn.jv-btn:nth-child(5n+3),.jv .jv-cards li:nth-child(5n+3) .jv-card.jv-card{background:var(--bb-chip-2);color:var(--bb-chip-ink);border:2px solid color-mix(in srgb,var(--bb-chip-2) var(--bb-chip-mix),var(--bb-chip-line));box-shadow:3px 3px 0 var(--bb-chip-shadow)}
.jv .jv-quick .jv-btn.jv-btn:nth-child(5n+4),.jv .jv-cards li:nth-child(5n+4) .jv-card.jv-card{background:var(--bb-chip-3);color:var(--bb-chip-ink);border:2px solid color-mix(in srgb,var(--bb-chip-3) var(--bb-chip-mix),var(--bb-chip-line));box-shadow:3px 3px 0 var(--bb-chip-shadow)}
.jv .jv-quick .jv-btn.jv-btn:nth-child(5n+5),.jv .jv-cards li:nth-child(5n+5) .jv-card.jv-card{background:var(--bb-chip-4);color:var(--bb-chip-ink);border:2px solid color-mix(in srgb,var(--bb-chip-4) var(--bb-chip-mix),var(--bb-chip-line));box-shadow:3px 3px 0 var(--bb-chip-shadow)}
.jv .jv-tab{font-family:var(--ff-label);font-size:.64rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:9px 16px;min-height:38px;border:2px solid transparent;border-bottom:0;border-radius:10px 10px 0 0;background:transparent;color:var(--c-muted)}
.jv .jv-tab.on{background:var(--c-surface);color:var(--c-accent);border-color:var(--bb-edge)}
.jv .jv-tab:disabled{opacity:.85;cursor:not-allowed}
.jv .jv-toprow{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;padding-right:56px;border-bottom:2px solid var(--bb-edge)}
.jv .jv-ttl{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.jv .jv-ttl h2{margin:0;font-size:1.5rem;line-height:1.15;letter-spacing:-.01em;font-weight:700;color:var(--c-text)}
.jv .jv-sub{margin:4px 0 0;font-size:.84rem;color:var(--c-muted);font-family:var(--ff-read)}
.jv .jv-status{display:inline-flex;align-items:center;gap:7px;flex:none;margin-top:2px;padding:5px 12px;border:2px solid var(--bb-edge);border-radius:999px;background:var(--c-surface);font-size:.78rem;font-weight:600;color:var(--c-muted);font-family:var(--ff-read)}
.jv .jv-status i{width:8px;height:8px;border-radius:50%;background:#2FA04A}
.jv .jv-hang{position:relative;margin-top:52px}
.jv .jv-hang .jv-avatar{position:absolute;left:auto;right:92px;top:-44px;width:80px;height:51px;pointer-events:none}
.jv .jv-hang .jv-avatar.back{z-index:1}
.jv .jv-hang .jv-avatar.front{z-index:3}
.jv .jv-hang .jv-form{position:relative;z-index:2}
.jv .jv-form{background:var(--c-surface);-webkit-backdrop-filter:none;backdrop-filter:none;border:2px solid var(--bb-edge);border-radius:14px;box-shadow:3px 3px 0 var(--bb-bub-shadow);padding:6px 8px}
.jv .jv-mic{width:44px;height:44px;border-radius:12px;border:2px solid var(--bb-edge);box-shadow:2px 2px 0 var(--bb-bub-shadow);background:var(--bb-chip-0);color:var(--bb-chip-ink)}
.jv .jv-send.jv-send{min-height:44px;padding:0 20px;border-radius:12px;border:2px solid var(--bb-edge);box-shadow:2px 2px 0 var(--bb-bub-shadow);font-family:var(--ff-label);font-weight:700;font-size:.72rem;letter-spacing:.06em;text-transform:uppercase;justify-content:center;background:var(--c-accent);color:var(--c-accent-fg)}
.jv .jv-bub.you{background:var(--c-accent);color:var(--c-accent-fg)}
.jv .jv-board-bar .jv-modes{margin-left:auto;display:inline-flex;padding:3px;border:1.5px solid #0B1220;border-radius:10px;background:color-mix(in srgb,#fff 28%,transparent)}
.jv .jv-modes button{width:auto;min-height:30px;padding:5px 12px;border:0;border-radius:7px;background:transparent;color:var(--bb-bar-fg);font:600 .8rem var(--ff-read);cursor:pointer}
.jv .jv-modes button.on{background:#0F1420;color:#fff}
.jv .jv-board-bar .jv-modes + .jv-win-btn{margin-left:10px}
.jv .jv-stage-cap{margin:8px 14px;text-align:center;font-size:.8rem;color:var(--c-muted);font-family:var(--ff-read)}
.jv .jv-wb{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px;padding:12px}
.jv .jv-wb-tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.jv .jv-wb-tools button{width:auto;min-height:34px;padding:4px 12px;border:2px solid var(--bb-edge);border-radius:10px;background:var(--c-surface);color:var(--c-text);font:600 .8rem var(--ff-read);box-shadow:2px 2px 0 var(--bb-bub-shadow);cursor:pointer}
.jv .jv-wb-tools button.on{background:var(--c-accent);color:var(--c-accent-fg)}
.jv .jv-wb-tools button:disabled{opacity:.5;cursor:not-allowed}
.jv .jv-wb-colors{display:inline-flex;gap:6px;margin-left:4px}
.jv .jv-wb-tools .jv-wb-sw{width:26px;min-height:26px;height:26px;padding:0;border-radius:50%}
.jv .jv-wb-tools .jv-wb-sw.sw-ink{background:var(--c-text)}
.jv .jv-wb-tools .jv-wb-sw.sw-blue{background:var(--c-accent)}
.jv .jv-wb-tools .jv-wb-sw.sw-red{background:#E5483A}
.jv .jv-wb-tools .jv-wb-sw.sw-green{background:#2FA04A}
.jv .jv-wb-tools .jv-wb-sw.on{outline:3px solid var(--c-accent);outline-offset:2px}
.jv .jv-wb-fill{flex:1}
.jv .jv-wb-surface{position:relative;flex:1;min-height:200px;border:2px solid var(--bb-edge);border-radius:14px;background-color:var(--c-surface);background-image:radial-gradient(circle,var(--bb-dot) 1.3px,transparent 1.8px);background-size:30px 30px;box-shadow:3px 3px 0 var(--bb-bub-shadow);color:var(--c-text);overflow:hidden}
.jv .jv-wb-canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair}
.jv .jv-wb-hint{position:absolute;left:0;right:0;bottom:14px;margin:0;text-align:center;color:var(--c-muted);font-size:.85rem;font-family:var(--ff-read);pointer-events:none}
.jv .jv-video{flex:1;min-height:0;display:flex;flex-direction:column;gap:10px;padding:12px}
.jv .jv-video-frame{flex:1;min-height:200px;border:2px solid var(--bb-edge);border-radius:14px;overflow:hidden;background:linear-gradient(160deg,#1B3A78,#0F1C3D);box-shadow:3px 3px 0 var(--bb-bub-shadow);display:grid;place-items:center}
.jv .jv-video-frame video{width:100%;height:100%;object-fit:contain;background:#000}
.jv .jv-video-empty{display:grid;gap:6px;max-width:28rem;padding:20px;text-align:center;color:#EAF1FF;font-family:var(--ff-read)}
.jv .jv-video-empty strong{font-size:1rem}
.jv .jv-video-empty span{font-size:.85rem;opacity:.85}
.jv .jv-video-bar{display:flex;align-items:center;gap:10px;padding:8px 10px;border:2px solid var(--bb-edge);border-radius:12px;background:var(--c-surface);box-shadow:2px 2px 0 var(--bb-bub-shadow)}
.jv .jv-video-bar button{width:auto;min-height:34px;padding:4px 14px;border:2px solid var(--bb-edge);border-radius:10px;background:var(--c-surface);color:var(--c-text);font:600 .8rem var(--ff-read);cursor:pointer}
.jv .jv-video-bar button:disabled{opacity:.5;cursor:not-allowed}
.jv .jv-vb-seek{flex:1;min-width:0;accent-color:var(--c-accent)}
.jv .jv-vb-time{font-size:.78rem;font-family:var(--ff-display,ui-monospace,Consolas,monospace);color:var(--c-muted);white-space:nowrap}
.jv .jv-chat .jv-track{gap:6px;align-items:flex-start}
.jv .jv-chat .jv-track li{flex-direction:column;align-items:flex-start;gap:4px}
.jv .jv-chat .jv-track i{width:76px;height:6px;border:0;border-radius:3px;background:color-mix(in srgb,var(--c-text) 22%,transparent)}
.jv .jv-chat .jv-track li.done i,.jv .jv-chat .jv-track li.now i{background:var(--c-accent)}
.jv .jv-chat .jv-track span,.jv .jv-chat .jv-track li.now span{display:inline;font-family:var(--ff-read);font-size:.74rem;font-weight:600;letter-spacing:0;text-transform:none;color:var(--c-muted)}
.jv .jv-chat .jv-track li.now span{color:var(--c-text);font-weight:700}
.jv .jv-top .jv-tags{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 0}
.jv .jv-tag{padding:2px 10px;border-radius:8px;background:color-mix(in srgb,var(--c-text) 12%,transparent);font-size:.74rem;font-family:var(--ff-display,ui-monospace,Consolas,monospace);color:var(--c-muted)}
.jv .jv-speakrow{display:flex;align-items:center;gap:12px;margin:0 0 6px}
.jv .jv-speakline{display:inline-flex;align-items:center;gap:8px;color:var(--c-muted);font-size:.88rem;font-family:var(--ff-read)}
.jv .jv-speak-wave{display:inline-flex;align-items:flex-end;gap:2px;height:14px}
.jv .jv-speak-wave i{display:block;width:3px;height:6px;border-radius:1px;background:var(--c-accent);animation:jv-wave2 .7s ease-in-out infinite}
.jv .jv-speak-wave i:nth-child(2){animation-delay:.15s}
.jv .jv-speak-wave i:nth-child(3){animation-delay:.3s}
@keyframes jv-wave2{0%,100%{height:5px}50%{height:14px}}
@media (prefers-reduced-motion:reduce){.jv .jv-speak-wave i{animation:none}}
.jv .jv-speakrow .jv-btn.jv-stop{border-radius:999px}
.jv .jv-col{display:flex;flex-direction:column;gap:6px;min-width:0;flex:1}
.jv .jv-hero.old{margin-top:0}
.jv .jv-provnote{margin:0;padding:2px 0 2px 10px;border-left:3px solid #E0A800;font-size:.8rem;line-height:1.4;color:var(--c-muted);font-family:var(--ff-read)}
.jv .jv-status.warn i{background:#E0A800}
.jv .jv-board-bar .jv-board-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--ff-read);font-size:1rem;font-weight:700;letter-spacing:0;text-transform:none}
.jv .jv-board-bar .jv-board-live{flex:none;white-space:nowrap;font-family:var(--ff-read);font-size:.8rem;opacity:.9}
.jv .jv-layout.jv-has-vis .jv-stage{margin:14px 14px 0;border:2px solid var(--bb-edge);border-radius:14px;box-shadow:3px 3px 0 var(--bb-bub-shadow);background-color:var(--c-surface-2);background-image:radial-gradient(circle,var(--bb-dot) 1.3px,transparent 1.8px);background-size:30px 30px;overflow:hidden}
.jv .jv-wb-notes{position:absolute;left:0;right:0;top:0;padding:16px 18px;pointer-events:none;color:var(--c-text);font-family:var(--ff-read);max-height:100%;overflow:hidden}
.jv .jv-wb-ntitle{margin:0 0 8px;font-size:.7rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--c-muted);font-family:var(--ff-display,ui-monospace,Consolas,monospace)}
.jv .jv-wb-notes ol{margin:0;padding:0;list-style:none;counter-reset:s;display:grid;gap:8px}
.jv .jv-wb-notes li{counter-increment:s;display:grid;grid-template-columns:auto 1fr;column-gap:10px;align-items:baseline;font-size:.98rem;line-height:1.4;animation:jv-write .5s ease-out both}
.jv .jv-wb-notes li::before{content:counter(s);font:700 .8rem var(--ff-display,ui-monospace,Consolas,monospace);width:24px;height:24px;display:grid;place-items:center;border-radius:50%;border:2px solid var(--bb-edge);background:var(--c-surface)}
.jv .jv-wb-notes li.now::before{background:var(--c-accent);color:var(--c-accent-fg)}
.jv .jv-wb-notes li.now span{background:linear-gradient(transparent 62%,color-mix(in srgb,var(--c-accent) 30%,transparent) 62%)}
.jv .jv-wb-notes code{grid-column:2;margin-top:2px;font:600 .95rem var(--ff-display,ui-monospace,Consolas,monospace);color:var(--c-accent);background:transparent;padding:0;overflow-wrap:anywhere}
.jv .jv-wb-answer{display:inline-block;margin:14px 0 0;padding:8px 14px;border:2.5px solid var(--bb-edge);border-radius:12px;background:var(--bb-chip-2);color:var(--bb-chip-ink);font-size:1rem;box-shadow:3px 3px 0 var(--bb-bub-shadow);animation:jv-write .5s ease-out both}
@keyframes jv-write{from{opacity:0;transform:translateX(-8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.jv .jv-wb-notes li,.jv .jv-wb-answer{animation:none}}
.jv .jv-avatar .av-leg{stroke:var(--av-eye);stroke-width:6;stroke-linecap:round}
.jv .jv-avatar .av-foot{fill:var(--av-eye)}
.jv .jv-who{display:none}
.jv .jv-para+.jv-para{margin-top:8px}
.jv .jv-term{background:color-mix(in srgb,var(--pin-c) 28%,transparent);border-bottom:2px solid var(--pin-c);border-radius:3px;padding:0 2px;color:inherit}
.jv .jv-pin3d.jv-pin3d{display:inline-flex;align-items:center;gap:6px;border:1.5px solid var(--bb-edge)}
.jv .jv-pin3d.jv-pin3d::before{content:"";flex:none;width:10px;height:10px;border-radius:50%;background:var(--pin-c,var(--c-accent));border:1.5px solid var(--bb-edge)}
.jv .jv-pin3d.jv-pin3d::after{content:"";position:absolute;left:50%;bottom:-9px;width:2px;height:9px;margin-left:-1px;background:var(--pin-c,var(--bb-edge));box-shadow:0 0 0 1px var(--bb-edge)}
.jv .jv-herotext{font-size:1rem;font-weight:500;line-height:1.55;letter-spacing:0}
.jv .jv-chip{font-family:var(--ff-display,ui-monospace,Consolas,monospace);font-size:.72rem;font-weight:500;border-radius:8px;border:1px solid color-mix(in srgb,var(--c-text) 30%,transparent);background:var(--c-surface-2);color:var(--c-text)}
.jv .jv-chip::before{content:"#"}

.jv .jv-comp{position:relative}
.jv .jv-comp::before{content:"";position:absolute;left:14px;top:50%;width:12px;height:12px;margin-top:-6px;border-radius:50%;background:#7CC6F0;border:1px solid #3B8FC4;pointer-events:none;z-index:1}
.jv .jv-form .jv-comp textarea{padding:10px 4px 10px 38px;min-height:44px;font-family:var(--ff-read);font-size:.95rem}
.jv .jv-dock{max-width:600px;width:100%;margin:0 auto}
.jv .jv-line,.jv .jv-bub,.jv .jv-msg.old,.jv .jv-herotext,.jv .jv-card2,.jv .jv-hint,.jv .jv-chip-txt{font-family:var(--ff-read)}
.jv .jv-comp{align-items:center}
.jv .jv-comp textarea{font-family:var(--ff-read);font-size:1rem;padding:10px 4px;min-height:48px}
.jv .jv-mic.on{background:var(--c-danger);color:#fff}
.jv .jv-form:focus-within{border-color:var(--c-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--c-accent) 25%,transparent)}
.jv .jv-board-bar .jv-win-btn{margin-left:auto;display:grid;place-items:center;width:30px;height:30px;padding:0;border:1px solid var(--bb-bar-fg);border-radius:4px;background:transparent;color:var(--bb-bar-fg);cursor:pointer}
@media (min-width:960px){
.jv .jv-thread>:first-child{margin-top:auto}
.jv{position:relative;max-width:none;padding:0;gap:0;grid-template-columns:72px minmax(0,1fr);align-content:start}
.jv>.jv-rail{display:flex;flex-direction:column;align-items:center;gap:12px;padding:18px 0;grid-column:1;grid-row:1 / span 4;position:sticky;top:0;height:100dvh;background:var(--c-surface-2);border-right:2px solid var(--bb-edge)}
.jv .jv-rail-logo{display:grid;place-items:center;width:44px;height:44px;margin-bottom:6px;border-radius:10px;border:1px solid var(--bb-edge);background:var(--bb-bar);color:var(--bb-bar-fg);box-shadow:var(--bb-bevel);font-family:var(--ff-label);font-weight:700;font-size:1.35rem;text-decoration:none}
.jv .jv-rail-btn{display:grid;place-items:center;width:44px;height:44px;padding:0;border-radius:10px;border:1px solid var(--bb-edge);background:var(--c-surface);color:var(--c-accent);box-shadow:var(--bb-bevel-light);cursor:pointer}
.jv .jv-rail-fill{flex:1}
.jv>.jv-head,.jv>.jv-layout,.jv>.jv-panels{grid-column:2}
.jv>.jv-head{position:fixed;top:12px;right:20px;z-index:6;padding:0;border:0;background:transparent;width:auto}
.jv:has(.jv-has-vis)>.jv-head{right:calc(var(--vis-w,680px) + 36px)}
.jv>.jv-head>div:first-child{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.jv .jv-layout,.jv .jv-layout:not(.jv-has-vis){max-width:none;margin:0;width:100%;gap:0;min-height:100dvh}
.jv .jv-layout.jv-has-vis{grid-template-columns:minmax(0,1fr) auto;align-items:stretch}
.jv .jv-layout.jv-has-vis .jv-chat .jv-barwrap,.jv .jv-layout.jv-has-vis .jv-chat .jv-thread,.jv .jv-layout.jv-has-vis .jv-chat .jv-dock,.jv .jv-layout.jv-has-vis .jv-chat .jv-cards,.jv .jv-layout.jv-has-vis .jv-chat .jv-chips,.jv .jv-layout.jv-has-vis .jv-chat .jv-top,.jv .jv-layout.jv-has-vis .jv-chat .jv-introbar{margin-left:0;margin-right:auto}
.jv .jv-chat{max-width:none;padding:0 24px 20px;min-height:100dvh}
.jv .jv-layout.jv-has-vis .jv-vis{position:sticky;top:0;height:100dvh;padding:16px 16px 16px 0;background:transparent;display:flex;flex-direction:column;order:2;justify-self:end}
.jv .jv-layout.jv-has-vis .jv-chat{order:1}
.jv .jv-layout.jv-has-vis .jv-board{flex:1;min-height:0;display:flex;flex-direction:column;border-radius:12px 12px 0 0;resize:horizontal;overflow:hidden;width:var(--vis-w,680px);min-width:360px;max-width:min(92vw,1200px)}
.jv .jv-layout.jv-has-vis .jv-stage{flex:1;min-height:0;display:flex;flex-direction:column;justify-content:center}
.jv .jv-chat{height:100dvh;min-height:0;overflow:hidden}
.jv .jv-chat .jv-thread,.jv .jv-chat .jv-cards,.jv .jv-chat .jv-chips,.jv .jv-chat .jv-quick,.jv .jv-chat .jv-introbar,.jv .jv-chat .jv-dock,.jv .jv-chat .jv-top{width:100%;max-width:640px;margin-left:auto;margin-right:auto}
.jv .jv-chat .jv-chips,.jv .jv-chat .jv-quick{justify-content:flex-start}
.jv .jv-quick .jv-btn.jv-btn{min-height:34px;padding:5px 12px;font-size:.84rem;border-radius:14px}
.jv .jv-chat .jv-thread{gap:4px;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding-top:22px;justify-content:flex-start;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--c-text) 22%,transparent) transparent}
.jv .jv-chat .jv-thread{scrollbar-width:none}
.jv .jv-chat .jv-thread::-webkit-scrollbar{display:none}
.jv .jv-thread-wrap{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}
.jv .jv-thread-wrap .jv-thread{flex:1}
.jv .jv-sbar{position:absolute;left:-14px;top:50%;width:4px;height:96px;margin-top:-48px;border-radius:4px;background:color-mix(in srgb,var(--c-text) 12%,transparent);opacity:0;transition:opacity .15s;pointer-events:none}
.jv .jv-sbar i{position:absolute;left:0;top:calc((96px - 30px) * var(--pos,0));width:4px;height:30px;border-radius:4px;background:color-mix(in srgb,var(--c-text) 45%,transparent)}
.jv .jv-thread-wrap:has(.jv-thread[data-overflow="1"]) .jv-sbar{opacity:1}
.jv .jv-layout{height:100dvh;min-height:0}
.jv .jv-layout.jv-has-vis .jv-askbar{order:3;display:flex;gap:8px;padding:8px 10px;border:1px solid var(--bb-edge);border-top:0;border-radius:0 0 12px 12px;background:var(--c-surface-2);box-shadow:var(--bb-lift)}
}
.jv{--sp-1:4px;--sp-2:8px;--sp-3:12px;--sp-4:16px;--sp-5:24px;--ctl:48px;--ctl-sm:40px;--rad:12px}
.jv .jv-tab{font-size:.75rem;letter-spacing:.05em;padding:10px 18px;min-height:42px}
.jv .jv-send.jv-send{font-size:.8rem;letter-spacing:.06em}
.jv .jv-track li.now span,.jv .jv-chat .jv-track li.now span{font-size:.72rem}
.jv .jv-status{font-size:.82rem;padding:6px 14px}
.jv .jv-sub,.jv .jv-stage-cap,.jv .jv-provnote{font-size:.82rem;line-height:1.45}
.jv .jv-stage-cap{margin:var(--sp-3) var(--sp-4)}
.jv .jv-herotext,.jv .jv-card2,.jv .jv-msg.old,.jv .jv-bub.you{font-size:1.02rem;line-height:1.55}
.jv .jv-card2,.jv .jv-msg.old,.jv .jv-bub.you{padding:12px 16px}
.jv .jv-bub.you{margin-bottom:0}
.jv .jv-msg.old{margin-bottom:0}
.jv .jv-form .jv-comp textarea{font-size:1rem;min-height:var(--ctl)}
.jv .jv-mic,.jv .jv-send.jv-send,.jv .jv-miclang{min-height:var(--ctl);height:var(--ctl)}
.jv .jv-mic{width:var(--ctl);font-family:var(--ff-read)}
.jv .jv-miclang{min-width:var(--ctl);padding:0 12px;border-radius:var(--rad);font-family:var(--ff-label);font-size:.75rem}
.jv .jv-quick .jv-btn.jv-btn,.jv .jv-speakrow .jv-btn.jv-btn,.jv .jv-picbtn.jv-picbtn,.jv .jv-askbar .jv-btn.jv-btn{min-height:var(--ctl-sm);border-radius:var(--rad);padding:6px 16px;font-size:.92rem;font-weight:600}
.jv .jv-speakrow .jv-btn.jv-stop{border-radius:var(--rad)}
.jv .jv-picbtn.jv-picbtn{border:2px solid var(--bb-edge);box-shadow:2px 2px 0 var(--bb-bub-shadow);margin:0}
.jv .jv-speakline{font-size:.9rem}
.jv .jv-hero{align-items:flex-start}
.jv .jv-hero>.jv-avatar.mini{margin:6px 0 0}
@media (min-width:960px){
.jv .jv-chat .jv-thread,.jv .jv-chat .jv-cards,.jv .jv-chat .jv-chips,.jv .jv-chat .jv-quick,.jv .jv-chat .jv-introbar,.jv .jv-chat .jv-dock,.jv .jv-chat .jv-top{max-width:46rem}
.jv .jv-hero{max-width:min(96%,44rem)}
.jv .jv-msg.old{max-width:min(94%,44rem)}
.jv .jv-quick .jv-btn.jv-btn{min-height:var(--ctl-sm);padding:6px 16px;font-size:.92rem;border-radius:var(--rad)}
.jv .jv-chat .jv-thread{gap:var(--sp-3);padding-top:var(--sp-5);padding-bottom:var(--sp-2);-webkit-mask-image:linear-gradient(to bottom,transparent 0,#000 28px);mask-image:linear-gradient(to bottom,transparent 0,#000 28px)}
.jv .jv-chat .jv-thread>*{margin-top:0}
.jv .jv-chat .jv-thread>:first-child{margin-top:auto}
.jv .jv-quick{padding:var(--sp-2) 2px var(--sp-3)}
.jv .jv-speakrow{margin:0;min-height:var(--ctl-sm);gap:var(--sp-3)}
.jv .jv-hang{margin-top:var(--sp-5)}
.jv .jv-chat .jv-top{gap:var(--sp-3)}
}
.jv .jv-layout.jv-has-vis .jv-askbar{gap:var(--sp-2);padding:var(--sp-3)}
@media (prefers-reduced-motion:reduce){.jv .jv-btn.jv-btn:active{transform:none}}
`;

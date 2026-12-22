/**
 * The Ask screen's look: the quiet one. (The file keeps its old name so imports and docs keep working.) It is a layer on top of JARVIS_CSS that only touches
 * `.jv` and the page ground behind it. It owns NO palette: every colour is read from the shared tokens in app/tokens.css, so the screen follows the
 * Light / Dark / Match-my-device switch and every pair is already checked by tests/ui/tokens.test.ts. One family (Geist), the serif face for the page title only,
 * sentence-case labels, 1px lines, one soft lift in light and none in dark. No bevels, no dotted ground, no rainbow chips, no mono capitals.
 *
 * Layout: a phone is one column (header, picture card, thread, composer, bottom nav). From 960px it is a rail, the conversation column and the picture panel.
 * The header is a grid so the steps sit under the title and never over the thread.
 */
const TOKENS =
  "--bb-edge:var(--c-input-line);--bb-hair:var(--c-line);--ff-read:var(--ff-body);" +
  "--sp-1:4px;--sp-2:8px;--sp-3:12px;--sp-4:16px;--sp-5:24px;--ctl:44px;--rad:14px;--vis-w:clamp(380px,42vw,600px);";

export const BITBLUE_CSS = `
.jv{${TOKENS}font-family:var(--ff-body);max-width:none;margin:0;padding:0 0 calc(76px + env(safe-area-inset-bottom,0px));gap:0;display:block}
body:has(.jv){background:var(--c-bg);background-image:none}
.jv.jv-off{max-width:640px;margin:0 auto;padding:16px;display:grid;gap:14px}
.jv .jv-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}

.jv .jv-btn.jv-btn{min-height:var(--ctl);border-radius:var(--r-pill);border:1px solid var(--bb-edge);background:transparent;color:var(--c-text);font-size:.95rem;font-weight:600;padding:6px 16px;box-shadow:none}
.jv .jv-btn.jv-btn.pri{background:var(--c-accent);border-color:transparent;color:var(--c-accent-fg)}
.jv .jv-btn.jv-btn.sec{background:transparent}
.jv .jv-skip.jv-skip{min-height:var(--ctl);border-radius:var(--r-pill);border:1px solid var(--bb-hair);box-shadow:none}
.jv .jv-card.jv-card,.jv .jv-starter.jv-starter{border:1px solid var(--bb-hair);border-radius:var(--r-3);box-shadow:none;background:var(--c-surface)}
.jv .jv-card.jv-card:hover,.jv .jv-starter.jv-starter:hover{transform:none;border-color:var(--c-accent);box-shadow:none}
.jv details{border:1px solid var(--bb-hair);border-radius:var(--r-2);box-shadow:none}
.jv summary{font-weight:600;padding-block:12px}
.jv details h3,.jv .jv-read div{font-family:var(--ff-body);font-weight:600;letter-spacing:0;text-transform:none}
.jv .jv-card-tag,.jv .jv-starter-tag{letter-spacing:0;text-transform:none;font-size:.78rem}
.jv textarea,.jv input[type="text"]{color:var(--c-text);background:transparent}

.jv .jv-top{display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"title side" "steps steps" "topic topic";align-items:center;column-gap:var(--sp-3);row-gap:var(--sp-2);position:relative;padding:12px 16px;border-bottom:1px solid var(--bb-hair);background:var(--c-bg)}
.jv .jv-top-main{display:contents}
.jv .jv-title{grid-area:title;margin:0;font-family:var(--ff-serif);font-weight:400;font-size:1.75rem;line-height:1.1;letter-spacing:0;color:var(--c-text)}
.jv .jv-t-long{display:none}
.jv .jv-top-side{grid-area:side;display:flex;align-items:center;gap:var(--sp-2);min-width:0}
.jv .jv-topic{grid-area:topic;min-width:0}
.jv .jv-topic h2{margin:0;font-size:1rem;font-weight:600;color:var(--c-text)}
.jv .jv-tags{display:flex;flex-wrap:wrap;gap:0;margin:0 0 2px;font-size:.78rem;color:var(--c-muted)}
.jv .jv-tag{padding:0;background:transparent;font-size:inherit;color:inherit}
.jv .jv-tag+.jv-tag::before{content:"\\00b7";margin:0 8px}
.jv .jv-demo{position:static;transform:none;grid-column:1 / -1;justify-self:start;margin:0}
.jv .jv-status{display:none;align-items:center;gap:7px;padding:3px 12px;border:1px solid var(--bb-hair);border-radius:var(--r-pill);background:transparent;font-size:.8rem;font-weight:500;color:var(--c-muted);white-space:nowrap}
.jv .jv-status i{width:8px;height:8px;border-radius:50%;background:var(--c-success)}
.jv .jv-status.warn{display:inline-flex;background:var(--c-warning-soft);border-color:transparent;color:var(--c-warning)}
.jv .jv-status.warn i{background:var(--c-warning)}
.jv .jv-top .jv-menu .jv-more{width:var(--ctl);height:var(--ctl);border-radius:50%;border:1px solid var(--bb-hair);background:var(--c-surface);color:var(--c-text);box-shadow:none}

.jv .jv-track{grid-area:steps;display:flex;flex-wrap:wrap;gap:var(--sp-2);margin:0;padding:0;list-style:none;align-items:center}
.jv .jv-track li{flex:none;display:inline-flex;flex-direction:row;align-items:center;gap:0;padding:4px 10px;border-radius:var(--r-pill);border:1px solid var(--bb-hair);background:transparent;font-size:.8125rem;font-weight:500;color:var(--c-muted)}
.jv .jv-track li.done{background:var(--c-accent-soft);border-color:transparent}
.jv .jv-track li.now{background:var(--c-accent);border-color:transparent;color:var(--c-accent-fg);font-weight:600}
.jv .jv-track span{display:inline;white-space:normal;overflow:visible;text-overflow:clip}
.jv .jv-track .jv-sr{display:inline}

.jv .jv-way{display:flex;gap:6px;align-items:center}
.jv .jv-way-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:var(--ctl);height:var(--ctl);padding:0 14px;border-radius:var(--r-pill);border:1px solid var(--bb-hair);background:var(--c-surface);color:var(--c-text);font:500 .875rem var(--ff-body);white-space:nowrap;cursor:pointer}
.jv .jv-way-btn[aria-pressed="true"].jv-way-slow{border-color:transparent;background:var(--c-accent-soft);color:var(--c-accent-ink);font-weight:600}
@media (max-width:639px){
.jv .jv-way-voice{padding:0}
.jv .jv-way-voice .jv-way-t{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
}

.jv .jv-vis{position:static;margin:12px 16px 0;padding:10px;border:1px solid var(--bb-hair);border-radius:var(--r-3);background:var(--c-surface-alt);display:flex;flex-direction:column;gap:10px;min-width:0}
.jv .jv-vis.jv-pin{position:sticky;top:0;z-index:6}
.jv .jv-vis.is-hidden{padding:6px;background:transparent;border-color:transparent}
.jv .jv-vis.is-hidden .jv-board{display:none}
.jv .jv-board{display:flex;flex-direction:column;gap:10px;min-width:0;border:0;border-radius:0;background:transparent;box-shadow:none;overflow:visible}
.jv .jv-board-bar{display:flex;align-items:center;gap:var(--sp-2);min-height:0;padding:0;background:transparent;border:0;flex-wrap:nowrap}
.jv .jv-board-name,.jv .jv-board-live{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.jv .jv-modes{flex:1 1 0;min-width:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;padding:3px;border:1px solid var(--bb-hair);border-radius:var(--r-pill);background:var(--c-surface)}
.jv .jv-modes button{width:auto;min-width:0;min-height:var(--ctl);padding:0 6px;border:0;border-radius:var(--r-pill);background:transparent;color:var(--c-text);font:500 .875rem var(--ff-body);white-space:normal;overflow:visible;text-overflow:clip;line-height:1.15;cursor:pointer}
.jv .jv-modes button[aria-selected="true"]{background:var(--c-accent);color:var(--c-accent-fg);font-weight:600}
.jv .jv-win-btn{flex:none;display:grid;place-items:center;width:var(--ctl);height:var(--ctl);padding:0;border:1px solid var(--bb-hair);border-radius:50%;background:var(--c-surface);color:var(--c-text);cursor:pointer}
.jv .jv-tabpanel{display:flex;flex-direction:column;gap:10px;min-width:0}
.jv .jv-stage{background:var(--c-surface);border:1px solid var(--bb-hair);border-radius:var(--r-3);margin:0;padding:8px;overflow:hidden;box-shadow:none}
.jv .jv-stage svg{display:block;width:100%;height:auto;min-height:0}
.jv .jv-stage-cap{margin:0;text-align:center;font-size:.875rem;line-height:1.4;color:var(--c-muted)}
.jv .jv-read{border:0;padding:0}
.jv .jv-askbar{display:flex;flex-wrap:wrap;gap:var(--sp-2);align-items:center;margin:0;padding:0;border:0;background:transparent;box-shadow:none}
.jv .jv-askbar:empty{display:none}
.jv .jv-picbtn.jv-picbtn{min-height:var(--ctl);margin:0;padding:6px 16px;border:1px solid var(--bb-edge);border-radius:var(--r-pill);background:var(--c-surface);color:var(--c-text);font-size:.9rem;font-weight:600;box-shadow:none}
.jv .jv-askbar .jv-picbtn.on{background:var(--c-accent);border-color:transparent;color:var(--c-accent-fg)}

.jv .jv-wb{display:flex;flex-direction:column;gap:var(--sp-2);padding:0}
.jv .jv-wb-tools{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.jv .jv-wb-tools button{width:auto;min-height:var(--ctl);min-width:var(--ctl);padding:4px 14px;border:1px solid var(--bb-edge);border-radius:var(--r-pill);background:var(--c-surface);color:var(--c-text);font:600 .875rem var(--ff-body);box-shadow:none;cursor:pointer}
.jv .jv-wb-tools button.on{background:var(--c-accent);border-color:transparent;color:var(--c-accent-fg)}
.jv .jv-wb-tools button:disabled{opacity:.5;cursor:not-allowed}
.jv .jv-wb-colors{display:inline-flex;gap:6px;margin-left:4px}
.jv .jv-wb-tools .jv-wb-sw.jv-wb-sw{width:var(--ctl);height:var(--ctl);min-height:var(--ctl);padding:9px;border:0;border-radius:50%;background-clip:content-box}
.jv .jv-wb-tools .jv-wb-sw.sw-ink{background-color:var(--c-text)}
.jv .jv-wb-tools .jv-wb-sw.sw-blue{background-color:var(--c-accent)}
.jv .jv-wb-tools .jv-wb-sw.sw-red{background-color:var(--c-danger)}
.jv .jv-wb-tools .jv-wb-sw.sw-green{background-color:var(--c-success)}
.jv .jv-wb-tools .jv-wb-sw.on{outline:3px solid var(--c-accent);outline-offset:-3px}
.jv .jv-wb-fill{flex:1}
.jv .jv-wb-surface{position:relative;min-height:220px;border:1px solid var(--bb-hair);border-radius:var(--r-3);background:var(--c-surface);color:var(--c-text);overflow:hidden}
.jv .jv-wb-canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:crosshair}
.jv .jv-wb-hint{position:absolute;left:0;right:0;bottom:14px;margin:0;text-align:center;color:var(--c-muted);font-size:.875rem;pointer-events:none}
.jv .jv-wb-notes{position:absolute;left:0;right:0;top:0;padding:16px 18px;pointer-events:none;color:var(--c-text);max-height:100%;overflow:hidden}
.jv .jv-wb-ntitle{margin:0 0 8px;font-size:.8125rem;font-weight:600;color:var(--c-muted)}
.jv .jv-wb-notes ol{margin:0;padding:0;list-style:none;counter-reset:s;display:grid;gap:8px}
.jv .jv-wb-notes li{counter-increment:s;display:grid;grid-template-columns:auto 1fr;column-gap:10px;align-items:baseline;font-size:.98rem;line-height:1.4;animation:jv-write .5s ease-out both}
.jv .jv-wb-notes li::before{content:counter(s);font:600 .8rem var(--ff-body);width:24px;height:24px;display:grid;place-items:center;border-radius:50%;border:1px solid var(--bb-edge);background:var(--c-surface)}
.jv .jv-wb-notes li.now::before{background:var(--c-accent);border-color:transparent;color:var(--c-accent-fg)}
.jv .jv-wb-notes li.now span{background:linear-gradient(transparent 62%,color-mix(in srgb,var(--c-accent) 30%,transparent) 62%)}
.jv .jv-wb-notes code{grid-column:2;margin-top:2px;font:600 .95rem var(--ff-body);color:var(--c-accent-ink);background:transparent;padding:0;overflow-wrap:anywhere}
.jv .jv-wb-answer{display:inline-block;margin:14px 0 0;padding:8px 14px;border-radius:var(--r-pill);background:var(--c-success-soft);color:var(--c-success);font-size:1rem;font-weight:600;animation:jv-write .5s ease-out both}
@keyframes jv-write{from{opacity:0;transform:translateX(-8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.jv .jv-wb-notes li,.jv .jv-wb-answer{animation:none}}

.jv .jv-video{display:flex;flex-direction:column;gap:var(--sp-2);padding:0}
.jv .jv-video-frame{position:relative;width:100%;aspect-ratio:16 / 9;border:1px solid var(--bb-hair);border-radius:var(--r-3);overflow:hidden;background:var(--c-surface);display:grid;place-items:center}
.jv .jv-video-frame video,.jv .jv-video-frame iframe{position:absolute;inset:0;width:100%;height:100%;border:0;object-fit:contain;background:#000}
.jv .jv-video-empty{display:grid;gap:4px;max-width:28rem;padding:12px 16px;text-align:center;color:var(--c-text);justify-items:center}
.jv .jv-video-empty h2{margin:0;font-size:1rem;font-weight:600}
.jv .jv-video-empty span:not(.jv-video-ic){font-size:.875rem;color:var(--c-muted)}
.jv .jv-video-empty .jv-video-ic{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--c-accent-soft);color:var(--c-accent-ink);margin-bottom:4px}
.jv .jv-video-loading{display:grid;gap:10px;justify-items:center;padding:20px;color:var(--c-muted);font-size:.875rem;text-align:center}
.jv .jv-video-spin{width:28px;height:28px;border-radius:50%;border:3px solid var(--c-line);border-top-color:var(--c-accent);animation:jv-spin 1s linear infinite}
@keyframes jv-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.jv .jv-video-spin{animation:none}}
:root[data-motion="reduce"] .jv .jv-video-spin{animation:none}
.jv .jv-video-bar{display:flex;flex-wrap:wrap;align-items:center;gap:var(--sp-2);padding:6px 8px;border:1px solid var(--bb-hair);border-radius:var(--r-3);background:var(--c-surface)}
.jv .jv-video-bar button{width:auto;min-height:var(--ctl);min-width:var(--ctl);padding:4px 14px;border:1px solid var(--bb-edge);border-radius:var(--r-pill);background:var(--c-surface);color:var(--c-text);font:600 .875rem var(--ff-body);cursor:pointer}
.jv .jv-video-bar button:disabled{opacity:.5;cursor:not-allowed}
.jv .jv-vb-seek{flex:1 1 120px;min-width:0;min-height:var(--ctl);accent-color:var(--c-accent)}
.jv .jv-vb-time{font-size:.8rem;font-variant-numeric:tabular-nums;color:var(--c-muted);white-space:nowrap}

.jv .jv-chat{display:flex;flex-direction:column;min-width:0;padding:14px 16px 0;min-height:0}
.jv .jv-thread-wrap{display:flex;flex-direction:column;min-width:0}
.jv .jv-thread{display:flex;flex-direction:column;gap:var(--sp-3);min-height:0;padding:0 0 var(--sp-3);justify-content:flex-start}
.jv .jv-thread>*{flex-shrink:0}
.jv .jv-sbar{display:none}
.jv .jv-hero{display:block;margin:0;max-width:min(100%,44rem)}
.jv .jv-hero.old{margin:0}
.jv .jv-hero>.jv-avatar.mini,.jv .jv-hang .jv-avatar,.jv .jv-who{display:none}
.jv .jv-card2,.jv .jv-msg.old{position:relative;background:transparent;border:0;border-radius:0;box-shadow:none;padding:0;color:var(--c-text);font-size:1.02rem;font-weight:400;line-height:1.55;min-height:0}
.jv .jv-msg.old{align-self:flex-start;max-width:min(100%,44rem);color:var(--c-text)}
.jv .jv-herotext{font-family:var(--ff-body);font-size:1.02rem;font-weight:400;line-height:1.55;letter-spacing:0;color:var(--c-text)}
.jv .jv-card2 .jv-herotext,.jv .jv-card2 .jv-line,.jv .jv-msg.old .jv-line{color:var(--c-text)}
.jv .jv-para+.jv-para{margin-top:var(--sp-2)}
.jv .jv-msg.you{justify-content:flex-end}
.jv .jv-bub.you{background:var(--c-accent);color:var(--c-accent-fg);border:0;border-radius:20px 20px 6px 20px;padding:12px 18px;font-size:1rem;font-weight:400;line-height:1.5;max-width:min(88%,34rem);margin:0}
.jv .jv-echo{align-self:flex-end;display:flex;align-items:center;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin:0;font-size:.8125rem;color:var(--c-muted)}
.jv .jv-chip-ok{display:inline-block;padding:6px 12px;border-radius:var(--r-pill);background:var(--c-success-soft);color:var(--c-success);font-size:.875rem;font-weight:600}
.jv .jv-term{background:color-mix(in srgb,var(--pin-c) 28%,transparent);border-bottom:1px solid var(--pin-c);border-radius:3px;padding:0 2px;color:inherit}
.jv .jv-chip{border:1px solid var(--bb-hair);border-radius:var(--r-pill);background:transparent;color:var(--c-text);font-size:.8rem;font-weight:500}
.jv .jv-chip::before{content:none}
.jv .jv-provnote{margin:0;padding:2px 0 2px 10px;border-left:3px solid var(--c-warning);font-size:.82rem;line-height:1.45;color:var(--c-muted)}
.jv .jv-speakrow{display:flex;align-items:center;gap:var(--sp-3);margin:0 0 6px}
.jv .jv-speakline{display:inline-flex;align-items:center;gap:8px;color:var(--c-muted);font-size:.9rem}
.jv .jv-speak-wave{display:inline-flex;align-items:flex-end;gap:2px;height:14px}
.jv .jv-speak-wave i{display:block;width:3px;height:6px;border-radius:1px;background:var(--c-accent);animation:jv-wave2 .7s ease-in-out infinite}
.jv .jv-speak-wave i:nth-child(2){animation-delay:.15s}
.jv .jv-speak-wave i:nth-child(3){animation-delay:.3s}
@keyframes jv-wave2{0%,100%{height:5px}50%{height:14px}}
@media (prefers-reduced-motion:reduce){.jv .jv-speak-wave i{animation:none}}
.jv .jv-col{display:flex;flex-direction:column;gap:6px;min-width:0;flex:1}
.jv .jv-notebook{margin:14px 0 0;padding:12px 14px;border:1px solid var(--bb-hair);border-radius:var(--r-2);background:var(--c-accent-soft)}
.jv .jv-notebook h3{margin:0 0 4px;font-size:1rem}
.jv .jv-notebook p{margin:0 0 8px;font-size:.85rem;color:var(--c-muted)}
.jv .jv-notebook .jv-notes{margin:0 0 10px;display:grid;gap:6px}
.jv .jv-notebook .jv-note{display:flex;gap:10px;align-items:center;justify-content:space-between}
.jv .jv-notebook .jv-note span{margin:0;color:inherit;font-size:.95rem;font-weight:600}

.jv .jv-quick{padding:var(--sp-2) 0 var(--sp-3);justify-content:flex-start}
.jv .jv-quick .jv-btn.jv-btn{min-height:var(--ctl);padding:6px 16px;font-size:.95rem;box-shadow:none;border:1px solid var(--bb-edge);background:transparent;color:var(--c-text)}
.jv .jv-quick .jv-btn.jv-btn.pri{background:var(--c-accent);border-color:transparent;color:var(--c-accent-fg)}
.jv .jv-quick.lettered{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;counter-reset:opt;max-width:none}
.jv .jv-quick.lettered .jv-btn.jv-btn.choice{counter-increment:opt;width:100%;justify-content:flex-start;gap:12px;min-height:46px;padding:10px 14px;border-radius:var(--r-2);background:var(--c-surface);text-align:left;font-weight:500;font-size:.95rem;line-height:1.25}
.jv .jv-quick.lettered .jv-btn.jv-btn.choice:hover{border-color:var(--c-accent)}
.jv .jv-quick.lettered .jv-btn.jv-btn.choice::before{content:counter(opt,upper-alpha);flex:none;display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border:1px solid var(--bb-edge);border-radius:var(--r-1);font:500 .75rem var(--ff-body);color:var(--c-muted)}
.jv .jv-quick.lettered .jv-btn.jv-btn.sec,.jv .jv-quick.lettered .jv-btn.jv-btn.pri{grid-column:1 / -1;width:auto;justify-self:start}
.jv .jv-acts.jv-help{padding:0 0 var(--sp-2)}
.jv .jv-note{padding:0;font-size:.85rem}

.jv .jv-notice{display:flex;align-items:center;flex-wrap:wrap;gap:var(--sp-3);margin:0 0 var(--sp-2);padding:10px 12px 10px 16px;border:0;border-radius:var(--r-2);background:var(--c-accent-soft);font-size:.875rem;color:var(--c-text)}
.jv .jv-notice p{flex:1 1 220px;margin:0}
.jv .jv-notice .jv-acts{display:flex;flex-wrap:wrap;gap:6px;padding:0}
.jv .jv-notice .jv-btn.jv-btn{min-height:var(--ctl);padding:0 14px;border:0;font-size:.875rem;font-weight:600;box-shadow:none}
.jv .jv-notice .jv-btn.jv-btn.pri{background:var(--c-surface);color:var(--c-text)}
.jv .jv-notice .jv-btn.jv-btn.sec{background:transparent;color:var(--c-muted)}
.jv .jv-prep{margin:0 0 6px;padding:0 4px;font-size:.8rem;color:var(--c-muted)}

.jv .jv-dock{position:sticky;bottom:calc(60px + env(safe-area-inset-bottom,0px));z-index:5;margin:0;padding:var(--sp-2) 0 var(--sp-3);background:var(--c-bg)}
.jv .jv-hang{position:static;margin:0}
.jv .jv-form{background:transparent;-webkit-backdrop-filter:none;backdrop-filter:none;border:0;border-radius:0;box-shadow:none;padding:0}
.jv .jv-form:focus-within{border:0;box-shadow:none}
.jv .jv-form .jv-comp{position:relative;display:flex;align-items:center;gap:var(--sp-2);padding:6px 6px 6px 18px;background:var(--c-surface);border:1px solid var(--bb-edge);border-radius:var(--r-pill);box-shadow:var(--shadow-card)}
.jv .jv-form .jv-comp:focus-within{border-color:var(--c-accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--c-accent) 25%,transparent)}
.jv .jv-comp::before{display:none}
.jv .jv-form .jv-comp textarea{flex:1;min-width:0;min-height:var(--ctl);padding:10px 4px;border:0;border-radius:0;background:transparent;font-family:var(--ff-body);font-size:1rem}
.jv .jv-mic,.jv .jv-send.jv-send,.jv .jv-miclang{min-height:var(--ctl);height:var(--ctl)}
.jv .jv-mic{width:var(--ctl);border-radius:50%;border:1px solid var(--bb-edge);background:transparent;color:var(--c-text);box-shadow:none}
.jv .jv-mic.on{background:var(--c-danger);border-color:transparent;color:var(--c-bg)}
.jv .jv-miclang{min-width:var(--ctl);padding:0 12px;border-radius:var(--r-pill);font-size:.8rem;font-weight:600}
.jv .jv-send.jv-send{width:var(--ctl);min-width:var(--ctl);padding:0;justify-content:center;border-radius:50%;border:0;background:var(--c-accent);color:var(--c-accent-fg);font-size:.9rem}
.jv .jv-priv{margin:var(--sp-2) 0 0;padding:0;font-size:.8125rem;line-height:1.4;color:var(--c-muted);text-align:center}
.jv .jv-listen,.jv .jv-err{padding:4px 16px 0}

.jv .jv-pin3d.jv-pin3d{display:inline-flex;align-items:center;gap:6px;border:1.5px solid var(--bb-edge)}
.jv .jv-pin3d.jv-pin3d::before{content:"";flex:none;width:10px;height:10px;border-radius:50%;background:var(--pin-c,var(--c-accent));border:1.5px solid var(--bb-edge)}
.jv .jv-pin3d.jv-pin3d::after{content:"";position:absolute;left:50%;bottom:-9px;width:2px;height:9px;margin-left:-1px;background:var(--pin-c,var(--bb-edge));box-shadow:0 0 0 1px var(--bb-edge)}

.jv .jv-rail{display:none}

.jv-phonenav{position:fixed;left:0;right:0;bottom:0;z-index:30;display:block;padding:6px 8px calc(6px + env(safe-area-inset-bottom,0px));background:var(--c-bg);border-top:1px solid var(--c-line)}
.jv-phonenav ul{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2px;margin:0;padding:0;list-style:none}
.jv-phonenav li{min-width:0}
.jv-phonenav a,.jv-phonenav button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;width:100%;min-height:48px;padding:4px 2px;border:0;border-radius:var(--r-2);background:transparent;color:var(--c-muted);font:500 .75rem var(--ff-body);text-decoration:none;cursor:pointer}
.jv-phonenav a[aria-current="page"]{background:var(--c-accent-soft);color:var(--c-accent-ink);font-weight:600}
.jv-phonenav button:disabled{opacity:.55;cursor:not-allowed}
.jv-phonenav :is(a,button):focus-visible{outline:3px solid var(--c-focus);outline-offset:-3px}

@media (max-width:380px){
.jv .jv-top{padding-inline:12px}
.jv .jv-vis{margin-inline:12px;padding:8px}
.jv .jv-chat{padding-inline:12px}
.jv .jv-quick.lettered{grid-template-columns:minmax(0,1fr)}
.jv .jv-video-empty .jv-video-ic{display:none}
.jv .jv-form .jv-comp{padding-left:14px;gap:6px}
.jv .jv-miclang{padding:0 8px}
.jv .jv-way-btn{padding-inline:12px}
.jv .jv-way-voice{padding:0}
}
@media (max-width:639px) and (max-height:900px){
.jv .jv-stage svg{max-height:min(30vh,240px)}
.jv .jv-stage-cap{display:none}
}

@media (min-width:640px) and (max-width:959px){
.jv .jv-top,.jv .jv-vis,.jv .jv-chat{margin-inline:auto;max-width:760px;width:100%}
.jv .jv-vis{margin-top:12px}
.jv .jv-top,.jv .jv-chat{padding-inline:20px}
.jv .jv-title{font-size:2rem}
.jv .jv-stage svg{max-height:min(42vh,380px)}
}

@media (min-width:960px){
.jv:not(.jv-off){display:grid;grid-template-columns:88px minmax(0,1fr);align-content:start;padding:0}
.jv:not(.jv-off)>.jv-rail{display:flex;flex-direction:column;align-items:stretch;gap:6px;grid-column:1;grid-row:1 / span 3;position:sticky;top:0;z-index:10;height:100dvh;padding:20px 10px;background:var(--c-bg);border-right:1px solid var(--bb-hair)}
.jv:not(.jv-off)>.jv-layout,.jv:not(.jv-off)>.jv-panels{grid-column:2}
.jv .jv-layout{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);height:100dvh;min-width:0}
.jv .jv-layout.jv-has-vis{grid-template-columns:minmax(0,1fr) var(--vis-w)}
.jv .jv-top{grid-column:1;grid-row:1;padding:24px 40px 16px;column-gap:var(--sp-4)}
.jv .jv-title{font-size:2.25rem}
.jv .jv-t-long{display:inline}
.jv .jv-t-short{display:none}
.jv .jv-status{display:inline-flex}
.jv .jv-top-side{align-self:start;flex-wrap:wrap;justify-content:flex-end}
.jv .jv-chat{grid-column:1;grid-row:2;height:auto;min-height:0;padding:0 40px 20px;overflow:hidden}
.jv .jv-thread-wrap{flex:1;min-height:0}
.jv .jv-thread{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:var(--sp-5) 0 var(--sp-2);scrollbar-width:none;-webkit-mask-image:linear-gradient(to bottom,transparent 0,#000 24px);mask-image:linear-gradient(to bottom,transparent 0,#000 24px)}
.jv .jv-thread::-webkit-scrollbar{display:none}
.jv .jv-chat .jv-thread,.jv .jv-chat .jv-cards,.jv .jv-chat .jv-chips,.jv .jv-chat .jv-quick,.jv .jv-chat .jv-introbar,.jv .jv-chat .jv-dock,.jv .jv-chat .jv-help{width:100%;max-width:46rem;margin-left:0;margin-right:auto}
.jv .jv-dock{position:static;padding:var(--sp-2) 0 0}
.jv .jv-vis,.jv .jv-vis.jv-pin{grid-column:2;grid-row:1 / span 2;position:sticky;top:0;height:100dvh;margin:0;padding:24px 28px 24px 24px;border:0;border-left:1px solid var(--bb-hair);border-radius:0;background:var(--c-surface-alt);overflow-y:auto;gap:14px}
.jv .jv-vis.is-hidden{padding:24px 12px;height:auto;align-self:start;background:transparent;border-left-color:transparent}
.jv .jv-board-bar{flex-wrap:nowrap}
.jv .jv-modes button{padding:0 14px}
.jv .jv-stage{padding:18px;border-radius:var(--r-3)}
.jv .jv-stage svg{max-height:60vh}
.jv .jv-layout:not(.jv-has-vis) .jv-chat{padding-top:0}
.jv .jv-quick.lettered{max-width:none}
.jv .jv-panels{padding:0 40px 40px}

.jv .jv-rail-logo{display:grid;place-items:center;width:44px;height:44px;margin:0 auto 18px;border-radius:12px;background:transparent;color:var(--c-accent);text-decoration:none}
.jv .jv-rail-btn{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:100%;min-height:56px;padding:10px 0;border:0;border-radius:var(--r-2);background:transparent;color:var(--c-muted);font:500 .8125rem var(--ff-body);text-decoration:none;box-shadow:none;cursor:pointer}
.jv .jv-rail-btn:hover:not(:disabled){background:var(--c-surface-2);color:var(--c-text)}
.jv .jv-rail-btn[aria-current="page"]{background:var(--c-accent-soft);color:var(--c-accent-ink);font-weight:600}
.jv .jv-rail-btn:disabled{opacity:.55;cursor:not-allowed}
.jv .jv-rail-fill{flex:1}
.jv .jv-rail-menu{position:relative;display:flex;flex-direction:column;align-items:center}
.jv .jv-rail-menu .jv-rail-btn{width:44px;min-height:44px;height:44px;padding:0;border:1px solid var(--bb-hair);border-radius:50%;margin:0 auto}
.jv .jv-rail-pop{position:absolute;left:calc(100% + 8px);bottom:0;z-index:20;min-width:200px;display:grid;gap:2px;padding:6px;background:var(--c-surface);border:1px solid var(--bb-hair);border-radius:var(--r-2);box-shadow:var(--shadow-card)}
.jv .jv-rail-pop button{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:44px;padding:6px 12px;border:0;border-radius:var(--r-1);background:transparent;color:var(--c-text);font:500 .9rem var(--ff-body);text-align:left;cursor:pointer}
.jv .jv-rail-pop button:hover{background:var(--c-surface-2)}
.jv .jv-rail-pop button[aria-checked="true"]{background:var(--c-accent-soft);color:var(--c-accent-ink);font-weight:600}
.jv-phonenav{display:none}
}
@media (max-width:959px){
.jv .jv-rail-menu{display:none}
}
`;

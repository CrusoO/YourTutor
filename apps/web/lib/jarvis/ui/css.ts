import { BITBLUE_CSS } from "./bitblue";
/** Styles for the guided tutor, built on the repo's colour tokens (light and dark follow the tokens). Inlined so the page stays self-contained. */
export const JARVIS_CSS = `
.jv{max-width:640px;margin:0 auto;padding:16px max(16px,env(safe-area-inset-left,0px)) max(32px,env(safe-area-inset-bottom,0px));color:var(--c-text);display:grid;gap:14px}
.jv *{box-sizing:border-box}
.jv h1{font-family:var(--ff-body,inherit);font-size:1.05rem;font-weight:700;letter-spacing:-.01em;line-height:1.2;margin:0}
.jv .jv-sub{margin:2px 0 0;color:var(--c-muted);font-size:.88rem}
.jv-demo{position:absolute;left:50%;top:-4px;transform:translateX(-50%);margin:0;padding:3px 12px;border-radius:999px;background:var(--c-warning);color:var(--c-bg);font-size:.76rem;font-weight:700;white-space:nowrap}
.jv-head{display:flex;gap:10px;align-items:center;justify-content:space-between;position:relative}
.jv .jv-btn.jv-btn{font-family:var(--ff-body,inherit);font-size:.95rem;font-weight:600;text-transform:none;letter-spacing:0;line-height:1.25;min-height:44px;min-width:44px;width:auto;max-width:100%;padding:8px 18px;border-radius:999px;border:1.5px solid var(--c-line);background:var(--c-surface);color:var(--c-text);cursor:pointer;text-align:left;display:inline-flex;align-items:center}
.jv .jv-btn.jv-btn.pri{background:var(--c-accent);border-color:var(--c-accent);color:var(--c-accent-fg,#fff)}
.jv .jv-btn.jv-btn.sec{background:transparent}
.jv .jv-btn.jv-btn:disabled{opacity:.65;cursor:default}
.jv-help{padding-top:0;align-items:center}
.jv-count{padding:0}
.jv :is(button,textarea,input,summary,a,[role="slider"],[role="button"]):focus-visible{outline:3px solid var(--c-focus);outline-offset:2px}
.jv .jv-switch{display:inline-flex;flex-direction:row;gap:10px;align-items:center;font-size:.95rem;font-weight:600;min-height:44px;cursor:pointer}
.jv .jv-switch input.jv-sw{box-sizing:border-box;min-width:44px;max-width:44px;min-height:26px;max-height:26px;appearance:none;-webkit-appearance:none;flex:none;position:relative;width:44px;height:26px;margin:0;padding:0;border-radius:999px;border:1.5px solid var(--c-line);background:var(--c-surface-2,var(--c-surface));cursor:pointer;transition:background .15s}
.jv .jv-switch input.jv-sw::before{content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:var(--c-muted);transition:transform .15s,background .15s}
.jv .jv-switch input.jv-sw:checked{background:var(--c-accent);border-color:var(--c-accent)}
.jv .jv-switch input.jv-sw:checked::before{transform:translateX(18px);background:var(--c-accent-fg,#fff)}
.jv-card{background:var(--c-surface);border:1px solid var(--c-line);border-radius:16px;overflow:hidden}
.jv-stage{background:var(--c-surface-2,var(--c-surface));padding:0}
.jv-stage svg{display:block;width:100%;height:auto;min-height:210px;touch-action:none;user-select:none}
.jv-read{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:6px;margin:0;padding:8px 12px 10px;border-top:1px solid var(--c-line)}
.jv-read div{font-size:.75rem;color:var(--c-muted)}
.jv-read dd{margin:0;font-size:.95rem;font-weight:600;color:var(--c-text);font-variant-numeric:tabular-nums}
.jv-read dt{margin:0}
.jv-s-axis{stroke:var(--c-muted);stroke-width:1.2;fill:none}
.jv-s-mirror,.jv-s-lens{stroke:var(--c-text);stroke-width:3.5;fill:none;stroke-linecap:round}
.jv-s-lens{stroke:var(--c-info)}
.jv-s-ray1{stroke:var(--c-info);stroke-width:2.2;fill:none;stroke-linecap:round}
.jv-s-ray2{stroke:var(--c-teal);stroke-width:2.2;fill:none;stroke-linecap:round}
.jv-s-ray3{stroke:var(--c-danger);stroke-width:2.2;fill:none;stroke-linecap:round}
.jv-s-back{stroke:var(--c-neutral);stroke-width:1.6;fill:none;stroke-dasharray:4 4;opacity:.8}
.jv-s-guide{stroke:var(--c-muted);stroke-width:1;fill:none;stroke-dasharray:2 3}
.jv-s-object{fill:var(--c-warning);stroke:var(--c-text);stroke-width:1}
.jv-s-image{fill:var(--c-teal);fill-opacity:.4;stroke:var(--c-teal);stroke-width:1.2}
.jv-s-virtualImage{fill:var(--c-teal);fill-opacity:.25;stroke:var(--c-teal);stroke-width:1.2;stroke-dasharray:3 2}
.jv-s-guess{fill:var(--c-muted);fill-opacity:.25;stroke:var(--c-text);stroke-width:1.8}
.jv-s-point{fill:var(--c-text);stroke:none}
.jv-s-bar{fill:var(--c-info);fill-opacity:.7;stroke:none}
.jv-s-barAccent{fill:var(--c-warning);stroke:none}
.jv-s-handle{fill:var(--c-accent);fill-opacity:.15;stroke:var(--c-accent);stroke-dasharray:3 3}
.jv-s-label{fill:var(--c-text);font:700 15px system-ui,sans-serif;stroke:none}
.jv-s-zone{fill:var(--c-accent);fill-opacity:.08;stroke:var(--c-accent);stroke-dasharray:3 3;stroke-opacity:.8}
.jv-zone{cursor:pointer}
.jv-zone:hover rect,.jv-zone:focus rect{fill-opacity:.22}
.jv-zone text{fill:var(--c-text);font:600 13px system-ui,sans-serif;pointer-events:none}
.jv-flame{fill:var(--c-warning);stroke:none}
.jv-wick{stroke:var(--c-text);stroke-width:1}
.jv-faded{opacity:.55}
.jv-band{fill:var(--c-warning);fill-opacity:.25}
.jv-fnote{fill:var(--c-warning);font:600 13px system-ui,sans-serif}
.jv-drag{cursor:grab}
.jv-drag:focus{outline:none}
.jv-drag:focus-visible .jv-hit{stroke:var(--c-focus);stroke-width:2.5;stroke-dasharray:4 3}
.jv-hit{fill:transparent;stroke:var(--c-accent);stroke-opacity:.35;stroke-dasharray:3 3}
.jv-grab path{fill:var(--c-accent);stroke:none}
@keyframes jv-in{from{opacity:0}to{opacity:1}}
.jv-appear{animation:jv-in .5s ease both}
@media (prefers-reduced-motion:reduce){.jv-appear{animation:none}}
:root[data-motion="reduce"] .jv-appear{animation:none}
.jv details{border:1px solid var(--c-line);border-radius:14px;background:var(--c-surface);padding:10px 14px}
.jv summary{cursor:pointer;font-weight:700;min-height:32px;color:var(--c-accent)}
.jv details h3{font-size:.78rem;letter-spacing:.06em;text-transform:uppercase;color:var(--c-muted);margin:12px 0 4px}
.jv details ol,.jv details ul{margin:0;padding-left:20px;overflow-wrap:anywhere}
.jv details{min-width:0;overflow-wrap:anywhere}
.jv details p{margin:6px 0}
.jv details li{margin-bottom:4px}
.jv code{font-size:.85em;background:var(--c-surface-2,transparent);padding:0 4px;border-radius:4px;overflow-wrap:anywhere}
.jv-meter{height:8px;background:var(--c-line);border-radius:4px;overflow:hidden}
.jv-meter i{display:block;height:100%;background:var(--c-accent)}
.jv-skill{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;margin-bottom:8px;font-size:.9rem}
.jv-skill .jv-meter{grid-column:1/-1}
.jv-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.jv-off a{color:var(--c-accent);font-weight:700}

/* The More menu */
.jv-menu{position:relative;flex:none}
.jv .jv-more{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;border:1.5px solid var(--c-line);background:var(--c-surface);color:var(--c-text);cursor:pointer;padding:0}
.jv .jv-panel{position:absolute;right:0;top:calc(100% + 6px);z-index:20;min-width:230px;display:grid;gap:2px;padding:6px;background:var(--c-surface);border:1px solid var(--c-line);border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.22)}
.jv .jv-item.jv-item{font-family:var(--ff-body,inherit);text-transform:none;letter-spacing:0;display:flex;align-items:center;min-height:44px;padding:6px 10px;border-radius:10px;font:inherit;font-size:.95rem;font-weight:600;color:var(--c-text);background:transparent;border:0;cursor:pointer;text-align:left;width:100%}
.jv button.jv-item:hover,.jv label.jv-item:hover{background:var(--c-surface-2,var(--c-line))}
/* The conversation: Brownie's newest line is a big card with the avatar peeking over it; older lines are quiet history */
.jv-layout{display:grid;gap:10px;min-width:0}
.jv-chat{display:flex;flex-direction:column;min-width:0;min-height:calc(100dvh - 110px)}
.jv-thread{display:flex;flex-direction:column;gap:10px;padding:6px 0 6px;min-height:140px;flex:1;justify-content:flex-end}
.jv-msg{display:flex;max-width:100%}
.jv-msg.you{justify-content:flex-end}
.jv-bub{overflow-wrap:anywhere}
.jv-bub p{margin:0}
.jv-bub.you{background:var(--c-surface-2,var(--c-surface));border:1px solid var(--c-line);color:var(--c-text);padding:8px 16px;border-radius:999px;font-size:.98rem;font-weight:550;max-width:min(88%,34rem)}
.jv-msg.old{display:block;color:var(--c-muted);font-size:.95rem;line-height:1.5;padding:0 4px;overflow-wrap:anywhere}
.jv-msg.old p{margin:0}
.jv-msg.old .jv-mnote{display:none}
.jv-echo{align-self:flex-end;margin:0 6px;font-size:.82rem;color:var(--c-muted)}
.jv-hero{position:relative;margin-top:108px;min-width:0}
.jv-card2{position:relative;z-index:1;background:var(--c-surface);border:1px solid var(--c-line);border-radius:26px;padding:20px 22px 22px;box-shadow:0 18px 40px -22px rgba(0,0,0,.5),0 1px 0 rgba(255,255,255,.04) inset}
.jv-who{margin:0 0 8px;font-size:.78rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--c-muted)}
.jv-herotext{font-family:var(--ff-body,inherit);font-size:clamp(1.05rem,.95rem + .5vw,1.3rem);font-weight:600;line-height:1.32;letter-spacing:-.012em;color:var(--c-text);overflow-wrap:anywhere}
.jv-herotext p{margin:0}
.jv-herotext .jv-mnote{margin:10px 0 0;font-family:var(--ff-body,inherit);font-size:.84rem;font-weight:500;letter-spacing:0;line-height:1.4;color:var(--c-muted)}
.jv-herotext .jv-mnote a{color:var(--c-accent);font-weight:700}
.jv details.jv-fold{margin-top:10px;border:0;background:transparent;padding:0;font-family:var(--ff-body,inherit);font-size:.9rem;font-weight:500;letter-spacing:0}
.jv-fold ul{margin:4px 0 0}
.jv ul.jv-lines{list-style:none;margin:10px 0 0;padding:0;display:flex;flex-direction:column;gap:6px}
.jv ul.jv-lines li{border:1px solid var(--c-line,currentColor);border-radius:12px;padding:8px 12px;font-size:.95rem}
.jv ul.jv-lines a{font-weight:600;text-decoration:underline;color:inherit;display:inline-block;min-height:24px}
/* the avatar: Brownie's face, two eyes and a mouth that glow above the card and change with what Brownie is doing */
.jv-avatar{position:absolute;left:26px;top:-118px;width:100px;height:118px;z-index:0;pointer-events:none;--av-eye:var(--c-accent)}
.jv-avatar svg{display:block;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 0 8px color-mix(in srgb,var(--av-eye) 55%,transparent))}
.jv-avatar .av-body{fill:var(--av-body,var(--c-accent-soft))}
.jv-avatar .av-shine{fill:none;stroke:#fff;stroke-opacity:.55;stroke-width:4;stroke-linecap:round}
.jv-avatar .av-eye,.jv-avatar .av-fill,.jv-avatar .av-dots circle{fill:var(--av-eye)}
.jv-avatar .av-line{fill:none;stroke:var(--av-eye);stroke-width:4.2;stroke-linecap:round}
.jv-avatar .av-z{fill:var(--av-eye);font:700 15px var(--ff-body,sans-serif);opacity:.85;animation:jv-bob 2.4s ease-in-out infinite}
.jv-avatar .av-eyes{transform-box:fill-box;transform-origin:center;animation:jv-blink 5s infinite}
.jv-avatar .av-talk{transform-box:fill-box;transform-origin:center;animation:jv-talk .3s ease-in-out infinite alternate}
.jv-avatar .av-ring{transform-box:fill-box;transform-origin:center;animation:jv-listen 1.1s ease-in-out infinite}
.jv-avatar .av-dots circle{animation:jv-bob 1.2s ease-in-out infinite}
.jv-avatar .av-dots circle:nth-child(2){animation-delay:.2s}.jv-avatar .av-dots circle:nth-child(3){animation-delay:.4s}
.jv-avatar.hello svg{animation:jv-hop .6s ease-out 2}
@keyframes jv-blink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}
@keyframes jv-talk{from{transform:scale(1,.55)}to{transform:scale(1.1,1.5)}}
@keyframes jv-listen{0%,100%{transform:scale(1)}50%{transform:scale(1.14)}}
@keyframes jv-hop{0%,100%{transform:translateY(0)}40%{transform:translateY(-9px)}}
.jv-dots{display:inline-flex;gap:5px;align-items:center;min-height:30px}
.jv-dot{width:8px;height:8px;border-radius:50%;background:var(--c-muted);animation:jv-bob 1s ease-in-out infinite}
.jv-dot:nth-of-type(2){animation-delay:.15s}.jv-dot:nth-of-type(3){animation-delay:.3s}
.jv-think{margin-left:6px;font-size:.9rem;color:var(--c-muted)}
@keyframes jv-bob{0%,80%,100%{opacity:.35;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
@keyframes jv-pop{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.jv-pop{animation:jv-pop .28s ease both}
@media (prefers-reduced-motion:reduce){.jv-pop,.jv-dot,.jv-mic.on::after,.jv-avatar .av-eyes,.jv-avatar .av-talk,.jv-avatar .av-ring,.jv-avatar .av-dots circle,.jv-avatar .av-z,.jv-avatar.hello svg{animation:none}}
:root[data-motion="reduce"] :is(.jv-pop,.jv-dot,.jv-mic.on::after,.jv-avatar .av-eyes,.jv-avatar .av-talk,.jv-avatar .av-ring,.jv-avatar .av-dots circle,.jv-avatar .av-z,.jv-avatar.hello svg){animation:none}
/* Example cards on the blank screen, and the lesson tracker */
/* the warm start: a Skip pill while Brownie greets, then three cards to begin with */
.jv-introbar{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:34px}
.jv-introtap{font-size:.84rem;font-weight:600;color:var(--c-accent);animation:jv-bob 1.6s ease-in-out infinite}
.jv .jv-skip.jv-skip{width:auto;margin:0;padding:6px 14px;border-radius:999px;border:1px solid var(--c-line);background:var(--c-surface);color:var(--c-muted);font:inherit;font-size:.84rem;font-weight:600;text-transform:none;letter-spacing:0;cursor:pointer}
.jv .jv-skip.jv-skip:hover{color:var(--c-text);border-color:var(--c-accent)}
.jv-cards{padding:4px 0 2px}
.jv-cards ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.jv .jv-card.jv-card{display:flex;flex-direction:column;align-items:flex-start;gap:4px;width:100%;min-height:118px;padding:14px 14px 16px;border-radius:20px;border:1px solid var(--c-line);background:var(--c-surface);color:var(--c-text);font:inherit;text-align:left;text-transform:none;letter-spacing:0;cursor:pointer;box-shadow:0 10px 24px -18px rgba(0,0,0,.5);transition:transform .15s,border-color .15s,box-shadow .15s}
.jv .jv-card.jv-card:hover{transform:translateY(-2px);border-color:var(--c-accent);box-shadow:0 14px 28px -16px color-mix(in srgb,var(--c-accent) 55%,transparent)}
.jv-card-ic{display:grid;place-items:center;width:38px;height:38px;border-radius:12px;margin-bottom:6px;color:var(--c-accent);background:color-mix(in srgb,var(--c-accent) 14%,transparent)}
.jv-card-tag{font-size:.7rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--c-muted)}
.jv-card-t{font-size:.98rem;font-weight:650;line-height:1.28;letter-spacing:-.005em}
.jv-note-t{display:flex;flex-direction:column;gap:4px}
.jv-note-prog{display:flex;flex-wrap:wrap;align-items:center;gap:2px 8px;font-size:.8rem;color:var(--c-muted)}
.jv-dots{display:inline-flex;flex:none;gap:5px}
.jv-note-when{white-space:nowrap}
.jv-dot{width:12px;height:12px;border-radius:50%;border:1.5px solid var(--c-accent);background:transparent}
.jv-dot.on{background:var(--c-accent)}
.jv-sorted h4{margin:10px 0 4px;font-size:.85rem}
.jv-sorted ul{list-style:none;margin:0;padding:0;font-size:.9rem}
.jv-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.jv-sure{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:6px 0}
.jv-sure-q{font-size:.85rem;color:var(--c-muted)}
.jv .jv-signoff{display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 10px;margin:6px 0;padding:6px 10px;border:1px solid var(--c-line);border-radius:10px;font-size:.8rem;color:var(--c-muted)}
.jv .jv-signoff strong{color:var(--c-text)}
.jv .jv-improve{width:100%;margin:12px 0;padding:10px 12px;border:1px solid var(--c-line);border-radius:12px;font-size:.85rem;text-align:left;box-sizing:border-box}
.jv .jv-improve-note{margin:4px 0 0;color:var(--c-muted)}
.jv-sure .jv-btn.on{background:var(--c-accent);border-color:var(--c-accent);color:var(--c-accent-fg,#fff)}
.jv .jv-sure .jv-btn.jv-btn{min-height:44px}
.jv-door-n{margin-top:4px;padding:3px 10px;border-radius:999px;font-size:.78rem;font-weight:700;white-space:nowrap;background:var(--c-accent);color:var(--c-accent-fg,#fff)}
@media (max-width:620px){.jv-door-n{margin:0 0 0 auto}.jv-cards ul{grid-template-columns:1fr}.jv .jv-card.jv-card{min-height:0;flex-direction:row;align-items:center;gap:12px;padding:12px 14px}.jv-card-ic{margin:0;flex:none}.jv-card-tag{display:none}}
@media (prefers-reduced-motion:reduce){.jv .jv-card.jv-card{transition:none}.jv-introtap{animation:none}}
.jv-starters{padding:6px 2px 2px}
.jv-starters-h{margin:0 0 10px;font-size:.84rem;font-weight:600;color:var(--c-muted)}
.jv-starters ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.jv .jv-starter.jv-starter{display:flex;flex-direction:column;align-items:flex-start;gap:6px;width:100%;min-height:84px;padding:14px 16px;border-radius:20px;border:1px solid var(--c-line);background:var(--c-surface);color:var(--c-text);font:inherit;text-align:left;text-transform:none;letter-spacing:0;cursor:pointer;box-shadow:0 10px 24px -18px rgba(0,0,0,.5);transition:transform .15s,border-color .15s}
.jv .jv-starter.jv-starter:hover{transform:translateY(-2px);border-color:var(--c-accent)}
.jv-starter-tag{font-size:.7rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--c-accent)}
.jv-starter-q{font-size:1rem;font-weight:600;line-height:1.3;letter-spacing:-.005em}
.jv-starters li:first-child{grid-column:1/-1}
.jv-track{list-style:none;margin:6px 0 0;padding:0;display:flex;gap:6px;align-items:center}
.jv-track li{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px;font-size:.74rem;font-weight:600;color:var(--c-muted)}
.jv-track i{display:block;height:4px;border-radius:2px;background:var(--c-line)}
.jv-track li.done i{background:var(--c-teal)}
.jv-track li.now{color:var(--c-text)}
.jv-track li.now i{background:var(--c-accent)}
.jv-track span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media (prefers-reduced-motion:reduce){.jv .jv-starter.jv-starter{transition:none}}
.jv-prep{margin:0 0 6px;padding:0 8px;font-size:.8rem;color:var(--c-muted)}
.jv-end{height:0}
.jv-chips{display:flex;flex-wrap:wrap;gap:6px;padding:2px 4px 4px}
.jv-chip{border:1px solid var(--c-line);border-radius:999px;padding:2px 10px;font-size:.8rem;font-weight:600;background:var(--c-surface-2,var(--c-surface))}
.jv-chip.rule{background:var(--c-warning);color:var(--c-bg);border-color:transparent}
.jv-acts{display:flex;flex-wrap:wrap;gap:10px;padding:8px 0 4px}
.jv-quick{padding:14px 2px 18px;justify-content:flex-start}
.jv-chat.welcome .jv-thread{justify-content:center}
.jv-chat.welcome .jv-quick{padding-bottom:28px}
.jv .jv-quick .jv-btn.jv-btn{font-size:1rem;padding:10px 22px;min-height:48px;background:var(--c-surface);border:1px solid var(--c-line);color:var(--c-text);box-shadow:0 6px 16px -10px rgba(0,0,0,.45)}
.jv .jv-quick .jv-btn.jv-btn.pri{background:var(--c-accent);border-color:var(--c-accent);color:var(--c-accent-fg,#fff)}
.jv .jv-quick .jv-btn.jv-btn.sec{background:var(--c-surface)}
.jv .jv-quick .jv-btn.jv-btn:focus-visible{outline:2px solid color-mix(in srgb,var(--c-accent) 60%,transparent);outline-offset:2px}
.jv-note{margin:0;padding:0 14px 12px;font-size:.85rem;color:var(--c-muted)}
/* The dock: a floating message box that stays at the bottom while the lesson scrolls */
.jv-dock{position:sticky;bottom:0;z-index:5;padding:8px 0 max(8px,env(safe-area-inset-bottom,0px))}
.jv-stop{margin:0 0 8px}
.jv-notice{margin:0 0 10px;padding:12px 14px;border-radius:18px;background:var(--c-surface);border:1px solid var(--c-line);font-size:.9rem}
.jv-notice p{margin:0}
.jv-notice .jv-acts{padding:8px 0 0}
.jv-form{background:color-mix(in srgb,var(--c-surface) 86%,transparent);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border:1px solid var(--c-line);border-radius:30px;box-shadow:0 14px 32px -18px rgba(0,0,0,.55);padding:6px}
.jv-comp{display:flex;gap:6px;align-items:flex-end;padding:0}
.jv-comp textarea{flex:1;min-width:0;font:inherit;font-size:1rem;padding:11px 14px;border:0;border-radius:22px;background:transparent;color:var(--c-text);resize:none;min-height:46px;max-height:9rem;field-sizing:content}
.jv .jv-comp textarea:focus-visible{outline:none}
.jv-form:focus-within{border-color:var(--c-accent)}
.jv-mic{position:relative;flex:none;display:grid;place-items:center;width:46px;height:46px;border-radius:50%;border:0;background:var(--c-surface-2,var(--c-line));color:var(--c-text);cursor:pointer;padding:0}
.jv-mic.on{background:var(--c-danger);color:#fff}
.jv-mic.on::after{content:"";position:absolute;inset:-5px;border-radius:50%;border:3px solid var(--c-danger);opacity:.6;animation:jv-ring 1.2s ease-out infinite}
@keyframes jv-ring{from{transform:scale(.85);opacity:.7}to{transform:scale(1.25);opacity:0}}
.jv .jv-send.jv-send{flex:none;min-height:46px;border-radius:999px;padding:8px 20px;justify-content:center}
.jv-listen{margin:0;padding:4px 16px 4px;font-size:.88rem;font-weight:700;color:var(--c-danger)}
.jv-priv{margin:0;padding:2px 16px 6px;font-size:.74rem;color:var(--c-muted)}
.jv-err{margin:0;padding:2px 16px 6px;font-size:.88rem;color:var(--c-danger)}
.jv .jv-picbtn.jv-picbtn{font-family:var(--ff-body,inherit);text-transform:none;letter-spacing:0;display:inline-flex;align-items:center;min-height:36px;margin:0 0 6px;padding:4px 14px;border-radius:999px;border:1px solid var(--c-line);background:var(--c-surface);color:var(--c-muted);font:inherit;font-size:.84rem;font-weight:600;cursor:pointer}
.jv-playing{cursor:ew-resize}
.jv-dragtip{fill:var(--c-accent);font:700 12px system-ui,sans-serif;animation:jv-nudge 1.4s ease-in-out infinite}
@keyframes jv-nudge{0%,100%{opacity:.55}50%{opacity:1}}
@media (prefers-reduced-motion:reduce){.jv-dragtip{animation:none}}
.jv-s-node{fill:var(--c-surface-2,var(--c-surface));stroke:var(--c-line);stroke-width:1.5}
.jv-s-nodeAccent{fill:color-mix(in srgb,var(--c-accent) 12%,var(--c-surface));stroke:var(--c-accent);stroke-width:1.5}
.jv-s-title{fill:var(--c-text);font:700 17px var(--ff-body,system-ui),sans-serif;stroke:none}
.jv-s-nodeText{fill:var(--c-text);font:600 14px var(--ff-body,system-ui),sans-serif;stroke:none}
.jv-s-caption{fill:var(--c-muted);font:500 13px var(--ff-body,system-ui),sans-serif;stroke:none}
.jv-s-arrow{stroke:var(--c-muted);stroke-width:2;fill:none;stroke-linecap:round;stroke-linejoin:round}
.jv-draw{stroke-dasharray:1;stroke-dashoffset:1;animation:jv-dash .7s ease forwards}
@keyframes jv-dash{to{stroke-dashoffset:0}}
@media (prefers-reduced-motion:reduce){.jv-draw{animation:none;stroke-dashoffset:0}}
:root[data-motion="reduce"] .jv-draw{animation:none;stroke-dashoffset:0}
.jv-cursor{transition:transform .55s cubic-bezier(.4,0,.2,1),opacity .6s;pointer-events:none}
.jv-cursor.idle{opacity:0}
.jv-cursor path{fill:var(--c-warning);stroke:var(--c-bg);stroke-width:1;filter:drop-shadow(0 1px 3px rgba(0,0,0,.35));transform-origin:0 0;animation:jv-twinkle2 1.6s ease-in-out infinite}
@keyframes jv-twinkle2{0%,100%{transform:scale(1) rotate(0)}50%{transform:scale(1.18) rotate(14deg)}}
@media (prefers-reduced-motion:reduce){.jv-cursor{transition:none}.jv-cursor path{animation:none}}
:root[data-motion="reduce"] :is(.jv-cursor,.jv-cursor path){transition:none;animation:none}
.jv-3d{position:relative;width:100%;aspect-ratio:7/5;min-height:230px;overflow:hidden;touch-action:none;cursor:grab;background:var(--c-surface-2,var(--c-surface))}
.jv-3d:active{cursor:grabbing}
.jv-3d-canvas{display:block;width:100%;height:100%}
.jv-3d-tools{position:absolute;left:10px;right:10px;bottom:8px;display:flex;justify-content:space-between;align-items:center;pointer-events:none;gap:8px}
.jv .jv-3d-tools .jv-picbtn.jv-picbtn{pointer-events:auto;margin:0;width:auto;flex:none}
.jv-3d-hint{font-size:.78rem;color:var(--c-muted)}
.jv .jv-pin3d.jv-pin3d{position:absolute;left:0;top:0;width:auto;min-width:0;min-height:0;height:auto;max-width:none;padding:3px 9px;margin:0;border-radius:999px;border:1px solid var(--c-line);background:color-mix(in srgb,var(--c-surface) 92%,transparent);color:var(--c-text);font:600 12px var(--ff-body,system-ui),sans-serif;text-transform:none;letter-spacing:0;line-height:1.3;white-space:nowrap;opacity:0;transition:opacity .3s;box-shadow:0 4px 12px -6px rgba(0,0,0,.5);cursor:default}
.jv-cursor3d{position:absolute;left:0;top:0;width:0;height:0;pointer-events:none;opacity:0;transition:transform .55s cubic-bezier(.4,0,.2,1),opacity .6s;z-index:5}
.jv-cursor3d .jv-ring{position:absolute;left:-22px;top:-22px;width:44px;height:44px;border-radius:50%;border:3px solid var(--c-warning);background:color-mix(in srgb,var(--c-warning) 22%,transparent);box-shadow:0 0 0 2px var(--c-bg),0 0 14px 2px var(--c-warning);animation:jv-ring 1.2s ease-in-out infinite}
.jv-cursor3d .jv-arrow{position:absolute;left:12px;top:12px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))}
.jv-cursor3d .jv-arrow path{fill:var(--c-warning);stroke:var(--c-bg);stroke-width:2;stroke-linejoin:round}
.jv-cursor3d .jv-cursor-label{position:absolute;left:38px;top:34px;padding:3px 9px;border-radius:999px;background:var(--c-warning);color:#1a1200;font:700 12px var(--ff-body,system-ui),sans-serif;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.4)}
.jv-cursor3d .jv-cursor-label:empty{display:none}
@keyframes jv-ring{0%,100%{transform:scale(.85);opacity:.9}50%{transform:scale(1.15);opacity:1}}
@media (prefers-reduced-motion:reduce){.jv-cursor3d .jv-ring{animation:none}}
@media (prefers-reduced-motion:reduce){.jv-cursor3d{transition:none}.jv-pin3d{transition:none}}
:root[data-motion="reduce"] :is(.jv-cursor3d,.jv-pin3d){transition:none}
.jv-askhit{fill:transparent;stroke:transparent;cursor:help}
.jv-askhit.stroke{fill:none;stroke-width:18;stroke-linecap:round}
.jv-askhit.on{stroke:var(--c-accent);stroke-opacity:.55;fill:var(--c-accent);fill-opacity:.15}
.jv-askhit.stroke.on{fill:none}
.jv-askpart:hover .jv-askhit{stroke:var(--c-accent);stroke-opacity:.35}
.jv-askpart:hover .jv-askhit:not(.stroke){fill:var(--c-accent);fill-opacity:.12}
.jv-askpart:focus{outline:none}
.jv-askpart:focus-visible .jv-askhit{stroke:var(--c-focus);stroke-opacity:1}
.jv-askbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.jv-askbar .jv-picbtn.jv-picbtn{width:auto;flex:none}
.jv-askbar .jv-picbtn.on{background:var(--c-accent);border-color:var(--c-accent);color:var(--c-accent-fg,#fff)}
.jv-board{background:var(--c-surface);border:1px solid var(--c-line);border-radius:24px;overflow:hidden;box-shadow:0 18px 40px -26px rgba(0,0,0,.5)}
.jv-vis{position:sticky;top:0;z-index:6;background:var(--c-bg);padding:6px 0 4px}
.jv-vis.is-hidden .jv-board{display:none}
.jv-stage svg{max-height:min(38vh,70vh)}
.jv-panels{display:grid;gap:14px;align-content:start}
.jv-panels:empty{display:none}
/* Small phones: tighter gutters and a figure that never needs scrolling sideways */
@media (max-width:380px){
  .jv{padding-left:max(10px,env(safe-area-inset-left,0px));padding-right:max(10px,env(safe-area-inset-right,0px));gap:10px}
  .jv .jv-btn.jv-btn{padding:8px 14px;font-size:.9rem}
  .jv-card2{padding:16px 16px 18px}
  .jv-avatar{left:18px}
}
/* Phones: the picture is pinned above and the message box below only while there is something to drag (the explore step). Otherwise it
   scrolls with the page, so a question and its choices always have the room. It is smaller on a short phone, and has no caption. */
@media (max-width:639px){
  .jv .jv-layout .jv-vis:not(.jv-pin){position:static}
}
@media (max-width:639px) and (max-height:900px){
  .jv .jv-layout .jv-stage svg{min-height:0;max-height:min(16vh,120px)}
  .jv .jv-layout .jv-stage-cap{display:none}
  .jv .jv-layout.jv-has-vis .jv-stage{margin-bottom:8px}
}
/* Tablets and small laptops: a wider single column */
@media (min-width:640px){
  .jv{max-width:760px;padding-top:24px}
}
/* Desktop: the picture is the shared board on the left, sticky, while the conversation runs on the right */
@media (min-width:960px){
  .jv{max-width:1600px;padding-left:max(48px,env(safe-area-inset-left,0px));padding-right:max(48px,env(safe-area-inset-right,0px));gap:18px;padding-top:32px}
  .jv-stage svg{max-height:70vh}
  .jv-layout.jv-has-vis{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:18px;align-items:start}
  .jv-layout.jv-has-vis .jv-vis{top:16px;padding:0;background:transparent}
  .jv-layout:not(.jv-has-vis){max-width:1040px;width:100%;margin:0 auto}
  .jv-s-label{font-size:12px}
  .jv-zone text{font-size:11px}
  .jv-fnote{font-size:11px}
  .jv-panels{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}
  .jv-panels:has(> :only-child){grid-template-columns:minmax(0,760px);justify-content:center}
}
@media (min-width:1280px){
  .jv-layout.jv-has-vis{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)}
}
`+BITBLUE_CSS;

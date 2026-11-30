/** Styles for the guided tutor, built on the repo's colour tokens (light and dark follow the tokens). Inlined so the page stays self-contained. */
export const JARVIS_CSS = `
.jv{max-width:680px;margin:0 auto;padding:16px max(16px,env(safe-area-inset-left,0px)) max(32px,env(safe-area-inset-bottom,0px));color:var(--c-text);display:grid;gap:14px}
.jv *{box-sizing:border-box}
.jv h1{font-size:1.35rem;line-height:1.2;margin:0}
.jv .jv-sub{margin:2px 0 0;color:var(--c-muted);font-size:.88rem}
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
/* The conversation */
.jv-layout{display:grid;gap:10px;min-width:0}
.jv-chat{display:flex;flex-direction:column;min-width:0;background:var(--c-surface);border:1px solid var(--c-line);border-radius:20px}
.jv-thread{display:flex;flex-direction:column;gap:8px;padding:16px 14px 6px;min-height:140px}
.jv-msg{display:flex;gap:8px;align-items:flex-end;max-width:100%}
.jv-msg.you{justify-content:flex-end}
.jv-msg.brownie.cont{margin-top:-2px}
.jv-mbody{min-width:0;max-width:min(86%,34rem)}
.jv-bub{padding:10px 14px;border-radius:18px;line-height:1.45;font-size:1.02rem;overflow-wrap:anywhere}
.jv-bub p{margin:0}
.jv-bub.brownie{background:var(--c-surface-2,var(--c-surface));border:1px solid var(--c-line);border-bottom-left-radius:6px}
.jv-bub.you{background:var(--c-accent);color:var(--c-accent-fg,#fff);border-bottom-right-radius:6px;max-width:min(86%,34rem)}
.jv-av{flex:none;width:34px;height:34px;border-radius:50%;background:var(--c-warning);display:grid;place-items:center;color:var(--c-bg)}
.jv-av svg{width:22px;height:22px}
.jv-av-gap{flex:none;width:34px}
.jv-line{min-height:0}
.jv-mnote{margin:4px 6px 0;font-size:.8rem;line-height:1.35;color:var(--c-muted)}
.jv-mnote a{color:var(--c-accent);font-weight:700}
.jv-echo{align-self:flex-end;margin:0 6px;font-size:.85rem;color:var(--c-muted);font-style:italic}
.jv details.jv-fold{margin-top:8px;border:0;background:transparent;padding:0;font-size:.9rem}
.jv-fold ul{margin:4px 0 0}
.jv-dots{display:inline-flex;gap:5px;align-items:center}
.jv-dot{width:7px;height:7px;border-radius:50%;background:var(--c-muted);animation:jv-bob 1s ease-in-out infinite}
.jv-dot:nth-of-type(2){animation-delay:.15s}.jv-dot:nth-of-type(3){animation-delay:.3s}
.jv-think{margin-left:6px;font-size:.88rem;color:var(--c-muted)}
@keyframes jv-bob{0%,80%,100%{opacity:.35;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}
@keyframes jv-pop{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.jv-pop{animation:jv-pop .28s ease both}
@media (prefers-reduced-motion:reduce){.jv-pop,.jv-dot,.jv-mic.on::after{animation:none}}
:root[data-motion="reduce"] :is(.jv-pop,.jv-dot,.jv-mic.on::after){animation:none}
.jv-end{height:0}
.jv-chips{display:flex;flex-wrap:wrap;gap:6px;padding:2px 14px 4px 56px}
.jv-chip{border:1px solid var(--c-line);border-radius:999px;padding:2px 10px;font-size:.8rem;font-weight:600;background:var(--c-surface-2,var(--c-surface))}
.jv-chip.rule{background:var(--c-warning);color:var(--c-bg);border-color:transparent}
.jv-acts{display:flex;flex-wrap:wrap;gap:8px;padding:8px 14px 12px}
.jv-quick{padding:4px 14px 10px 56px;justify-content:flex-start}
.jv .jv-quick .jv-btn.jv-btn{border-color:var(--c-accent);color:var(--c-accent);background:var(--c-surface)}
.jv .jv-quick .jv-btn.jv-btn.pri{background:var(--c-accent);color:var(--c-accent-fg,#fff)}
.jv-note{margin:0;padding:0 14px 12px;font-size:.85rem;color:var(--c-muted)}
/* The dock: stays at the bottom of the conversation while the lesson scrolls */
.jv-dock{position:sticky;bottom:0;z-index:5;background:var(--c-surface);border-top:1px solid var(--c-line);border-radius:0 0 20px 20px;padding-bottom:max(6px,env(safe-area-inset-bottom,0px))}
.jv-stop{margin:8px 14px 0}
.jv-notice{margin:10px 14px 0;padding:10px 12px;border-radius:14px;background:var(--c-surface-2,var(--c-surface));border:1px solid var(--c-line);font-size:.9rem}
.jv-notice p{margin:0}
.jv-notice .jv-acts{padding:8px 0 0}
.jv-comp{display:flex;gap:8px;align-items:flex-end;padding:10px 12px 4px}
.jv-comp textarea{flex:1;min-width:0;font:inherit;font-size:1rem;padding:10px 14px;border-radius:22px;border:1.5px solid var(--c-line);background:var(--c-bg);color:var(--c-text);resize:none;min-height:44px;max-height:9rem;field-sizing:content}
.jv-mic{position:relative;flex:none;display:grid;place-items:center;width:48px;height:48px;border-radius:50%;border:0;background:var(--c-accent);color:var(--c-accent-fg,#fff);cursor:pointer;padding:0}
.jv-mic.on{background:var(--c-danger)}
.jv-mic.on::after{content:"";position:absolute;inset:-5px;border-radius:50%;border:3px solid var(--c-danger);opacity:.6;animation:jv-ring 1.2s ease-out infinite}
@keyframes jv-ring{from{transform:scale(.85);opacity:.7}to{transform:scale(1.25);opacity:0}}
.jv .jv-send{flex:none}
.jv-listen{margin:0;padding:0 16px 4px;font-size:.88rem;font-weight:700;color:var(--c-danger)}
.jv-priv{margin:0;padding:0 16px 6px;font-size:.76rem;color:var(--c-muted)}
.jv-err{margin:0;padding:0 16px 6px;font-size:.88rem;color:var(--c-danger)}
.jv .jv-picbtn.jv-picbtn{font-family:var(--ff-body,inherit);text-transform:none;letter-spacing:0;display:inline-flex;align-items:center;min-height:44px;margin:0 0 6px;padding:6px 14px;border-radius:999px;border:1.5px solid var(--c-line);background:var(--c-surface);color:var(--c-text);font:inherit;font-size:.88rem;font-weight:600;cursor:pointer}
.jv-board{background:var(--c-surface);border:1px solid var(--c-line);border-radius:16px;overflow:hidden}
.jv-vis{position:sticky;top:0;z-index:6;background:var(--c-bg);padding:6px 0 4px}
@media (max-width:959px){.jv-vis.is-hidden .jv-board{display:none}}
.jv-stage svg{max-height:min(38vh,70vh)}
.jv-panels{display:grid;gap:14px;align-content:start}
.jv-panels:empty{display:none}
/* Small phones: tighter gutters and a figure that never needs scrolling sideways */
@media (max-width:380px){
  .jv{padding-left:max(10px,env(safe-area-inset-left,0px));padding-right:max(10px,env(safe-area-inset-right,0px));gap:10px}
  .jv h1{font-size:1.2rem}
  .jv .jv-btn.jv-btn{padding:8px 14px;font-size:.9rem}
  .jv-thread{padding-left:10px;padding-right:10px}
  .jv-chips,.jv-quick{padding-left:10px}
  .jv-mbody{max-width:88%}
  .jv-comp{padding-left:8px;padding-right:8px}
}
/* Tablets and small laptops: a wider single column */
@media (min-width:640px){
  .jv{max-width:760px;padding-top:24px}
  .jv h1{font-size:1.55rem}
  .jv-bub{font-size:1.06rem}
}
/* Desktop: the picture is the shared board on the left, sticky, while the conversation runs on the right */
@media (min-width:960px){
  .jv{max-width:1160px;gap:18px;padding-top:32px}
  .jv .jv-picbtn.jv-picbtn{display:none}
  .jv-stage svg{max-height:70vh}
  .jv-layout.jv-has-vis{grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:18px;align-items:start}
  .jv-layout.jv-has-vis .jv-vis{top:16px;padding:0;background:transparent}
  .jv-layout:not(.jv-has-vis){max-width:760px;width:100%;margin:0 auto}
  .jv-chat{min-height:520px}
  .jv-s-label{font-size:12px}
  .jv-zone text{font-size:11px}
  .jv-fnote{font-size:11px}
  .jv-panels{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}
  .jv-panels:has(> :only-child){grid-template-columns:minmax(0,760px);justify-content:center}
}
@media (min-width:1280px){
  .jv-layout.jv-has-vis{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)}
}
`;

/** Styles for the guided tutor, built on the repo's colour tokens (light and dark follow the tokens). Inlined so the page stays self-contained. */
export const JARVIS_CSS = `
.jv{max-width:680px;margin:0 auto;padding:16px max(16px,env(safe-area-inset-left,0px)) max(48px,env(safe-area-inset-bottom,0px));color:var(--c-text);display:grid;gap:14px}
.jv *{box-sizing:border-box}
.jv h1{font-size:1.4rem;line-height:1.2;margin:0}
.jv .jv-sub{margin:2px 0 0;color:var(--c-muted);font-size:.9rem}
.jv-head{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between}
.jv-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.jv .jv-tog.jv-tog,.jv .jv-btn.jv-btn{font-family:var(--ff-body,inherit);font-size:.95rem;font-weight:600;text-transform:none;letter-spacing:0;line-height:1.25;min-height:44px;min-width:44px;width:auto;max-width:100%;padding:8px 16px;border-radius:12px;border:1.5px solid var(--c-line);background:var(--c-surface);color:var(--c-text);cursor:pointer;text-align:left;display:inline-flex;align-items:center}
.jv .jv-tog.jv-tog{border-radius:999px;text-align:center;justify-content:center;padding:8px 14px}
.jv .jv-tog.jv-tog[aria-pressed="true"]{background:var(--c-accent);border-color:var(--c-accent);color:var(--c-accent-fg,#fff)}
.jv .jv-btn.jv-btn.pri{background:var(--c-accent);border-color:var(--c-accent);color:var(--c-accent-fg,#fff)}
.jv .jv-btn.jv-btn.sec{background:transparent}
.jv .jv-btn.jv-btn:disabled,.jv .jv-tog.jv-tog:disabled{opacity:.65;cursor:default}
.jv-help{padding-top:0;align-items:center}
.jv-count{padding:0}
.jv :is(button,textarea,input,summary,a,[role="slider"],[role="button"]):focus-visible{outline:3px solid var(--c-focus);outline-offset:2px}
.jv .jv-switch{display:inline-flex;flex-direction:row;gap:10px;align-items:center;font-size:.95rem;font-weight:600;min-height:44px;cursor:pointer}
.jv .jv-switch input.jv-sw{box-sizing:border-box;min-width:44px;max-width:44px;min-height:26px;max-height:26px;appearance:none;-webkit-appearance:none;flex:none;position:relative;width:44px;height:26px;margin:0;padding:0;border-radius:999px;border:1.5px solid var(--c-line);background:var(--c-surface-2,var(--c-surface));cursor:pointer;transition:background .15s}
.jv .jv-switch input.jv-sw::before{content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:var(--c-muted);transition:transform .15s,background .15s}
.jv .jv-switch input.jv-sw:checked{background:var(--c-accent);border-color:var(--c-accent)}
.jv .jv-switch input.jv-sw:checked::before{transform:translateX(18px);background:var(--c-accent-fg,#fff)}
.jv-card{background:var(--c-surface);border:1px solid var(--c-line);border-radius:16px;overflow:hidden}
.jv-bubble{margin-left:40px;padding:8px 12px;border-radius:14px 14px 4px 14px;background:var(--c-accent-soft,var(--c-surface));border:1px solid var(--c-line)}
.jv-bubble b{display:block;font-size:.72rem;color:var(--c-muted);text-transform:uppercase;letter-spacing:.06em}
.jv-bubble p{margin:0;overflow-wrap:anywhere}
.jv-say{display:flex;gap:10px;align-items:flex-start;padding:14px 14px 4px}
.jv-av{flex:none;width:38px;height:38px;border-radius:50%;background:var(--c-warning);display:grid;place-items:center}
.jv-av svg{width:24px;height:24px}
.jv-line{margin:0;font-size:1.02rem;line-height:1.45;min-height:3em;overflow-wrap:anywhere}
.jv-chips{display:flex;flex-wrap:wrap;gap:6px;padding:4px 14px}
.jv-chip{border:1px solid var(--c-line);border-radius:999px;padding:2px 10px;font-size:.8rem;font-weight:600;background:var(--c-surface-2,var(--c-surface))}
.jv-chip.rule{background:var(--c-warning);color:var(--c-bg);border-color:transparent}
.jv-acts{display:flex;flex-wrap:wrap;gap:8px;padding:8px 14px 14px}
.jv-note{margin:0;padding:0 14px 12px;font-size:.85rem;color:var(--c-muted)}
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
.jv-comp{display:flex;gap:8px;align-items:flex-end;padding:12px 14px 6px}
.jv-comp textarea,.jv-comp input{flex:1;min-width:0;font:inherit;font-size:1rem;padding:10px 12px;border-radius:12px;border:1.5px solid var(--c-line);background:var(--c-bg);color:var(--c-text);resize:none;min-height:44px}
.jv-priv{margin:0;padding:0 14px 12px;font-size:.78rem;color:var(--c-muted)}
.jv-err{margin:0;padding:0 14px 8px;font-size:.88rem;color:var(--c-danger)}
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

.jv-vis:empty{display:none}
.jv-ask{padding:12px 14px 0}
.jv-ask .jv-bubble{margin-left:auto;max-width:92%}
.jv-panels{display:grid;gap:14px;align-content:start}
.jv-panels:empty{display:none}
.jv-stage svg{max-height:70vh}
/* Small phones: tighter gutters and a figure that never needs scrolling sideways */
@media (max-width:380px){
  .jv{padding-left:max(10px,env(safe-area-inset-left,0px));padding-right:max(10px,env(safe-area-inset-right,0px));gap:10px}
  .jv h1{font-size:1.2rem}
  .jv .jv-tog.jv-tog,.jv .jv-btn.jv-btn{padding:8px 12px;font-size:.9rem}
  .jv-say,.jv-chips,.jv-acts,.jv-note,.jv-err,.jv-priv{padding-left:10px;padding-right:10px}
}
/* Tablets and small laptops: a wider single column */
@media (min-width:640px){
  .jv{max-width:760px;padding-top:24px}
  .jv h1{font-size:1.6rem}
  .jv-line{font-size:1.1rem}
}
/* Desktop: the figure stays in view on the left while Brownie talks on the right */
@media (min-width:960px){
  .jv{max-width:1160px;gap:18px;padding-top:32px}
  .jv-card.jv-has-vis{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);grid-template-areas:"ask ask" "vis talk";align-items:start}
  .jv-card.jv-has-vis .jv-ask{grid-area:ask;border-bottom:1px solid var(--c-line);padding-bottom:12px}
  .jv-card.jv-has-vis .jv-vis{grid-area:vis;position:sticky;top:16px;border-right:1px solid var(--c-line)}
  .jv-card.jv-has-vis .jv-talk{grid-area:talk;min-height:420px}
  .jv-card:not(.jv-has-vis){max-width:760px;width:100%;margin:0 auto}
  .jv-s-label{font-size:12px}
  .jv-zone text{font-size:11px}
  .jv-fnote{font-size:11px}
  .jv-panels{grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}
  .jv-panels:has(> :only-child){grid-template-columns:minmax(0,760px);justify-content:center}
}
@media (min-width:1280px){
  .jv-card.jv-has-vis{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)}
}
`;
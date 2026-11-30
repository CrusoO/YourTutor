"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { copy } from "@/lib/jarvis/copy";
import { keyValue, valueAtX, type DragMap } from "@/lib/jarvis/ui/drag";
import type { DragSpec, FigureView, Shape } from "@/lib/jarvis/types";

export interface CanvasDrag {
  spec: DragSpec;
  value: number;
  live: boolean;
  map: DragMap | null;
  onChange: (value: number) => void;
}

interface Props {
  view: FigureView;
  cues: string[];
  zonesLive: boolean;
  onZone: (id: string) => void;
  drag?: CanvasDrag;
  band?: { from: number; to: number } | null;
  /** Tap-to-ask: while on, parts of the picture can be tapped. `askable` says which shape ids answer; `picked` is the last one tapped. */
  ask?: { on: boolean; askable: (id: string) => boolean; label: (id: string) => string; picked: string | null; onPart: (id: string) => void };
}

function Candle({ s }: { s: Extract<Shape, { t: "object" }> }) {
  const sign = s.h < 0 ? -1 : 1;
  const h = Math.abs(s.h);
  const cls = s.style === "image" || s.style === "virtualImage" ? `jv-s-${s.style}` : "jv-s-object";
  return (
    <g transform={`translate(${s.x} ${s.y}) scale(1 ${sign})`} className={s.faded ? "jv-faded" : undefined}>
      <rect className={cls} x={-4} y={-h} width={8} height={h} rx={1} />
      <line className="jv-wick" x1={0} y1={-h} x2={0} y2={-h - 3} />
      <path className="jv-flame" d={`M0,${-h - 3} c-4,-5 -3,-9 0,-13 c3,4 4,8 0,13z`} />
    </g>
  );
}

function ShapeEl({ s }: { s: Shape }) {
  const cls = `jv-s-${s.style} jv-appear`;
  const dash = "dashed" in s && s.dashed ? "5 4" : undefined;
  switch (s.t) {
    case "line":
      return <line className={cls} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} strokeDasharray={dash} />;
    case "poly":
      return <polyline className={cls} points={s.points.map((p) => p.join(",")).join(" ")} strokeDasharray={dash} />;
    case "path":
      return <path className={cls} d={s.d} strokeDasharray={dash} />;
    case "circle":
      return <circle className={cls} cx={s.cx} cy={s.cy} r={s.r} />;
    case "rect":
      return <rect className={cls} x={s.x} y={s.y} width={s.w} height={s.h} />;
    case "text":
      return (
        <text className={cls} x={s.x} y={s.y} textAnchor={s.anchor ?? "start"}>
          {copy(s.text)}
        </text>
      );
    case "object":
      return (
        <g className="jv-appear">
          <Candle s={s} />
        </g>
      );
  }
}

/** An invisible, generous tap target over one shape, used only while tap-to-ask is on. Lines get a thick clear stroke; the rest a padded box. */
function AskHit({ s, picked, label, onPick }: { s: Shape; picked: boolean; label: string; onPick: () => void }) {
  const cls = `jv-askhit${picked ? " on" : ""}`;
  const keyp = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onPick();
    }
  };
  let hit: React.ReactNode = null;
  switch (s.t) {
    case "line":
      hit = <line className={`${cls} stroke`} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} />;
      break;
    case "poly":
      hit = <polyline className={`${cls} stroke`} points={s.points.map((p) => p.join(",")).join(" ")} />;
      break;
    case "path":
      hit = <path className={`${cls} stroke`} d={s.d} />;
      break;
    case "circle":
      hit = <circle className={cls} cx={s.cx} cy={s.cy} r={s.r + 10} />;
      break;
    case "rect":
      hit = <rect className={cls} x={s.x - 6} y={s.y - 6} width={s.w + 12} height={s.h + 12} rx={6} />;
      break;
    case "text":
      hit = <rect className={cls} x={s.x - 18} y={s.y - 18} width={36} height={26} rx={6} />;
      break;
    case "object": {
      const h = Math.abs(s.h);
      const top = s.h < 0 ? s.y : s.y - h - 20;
      hit = <rect className={cls} x={s.x - 14} y={top} width={28} height={h + 20} rx={6} />;
      break;
    }
  }
  return (
    <g role="button" tabIndex={0} aria-label={label} onClick={onPick} onKeyDown={keyp} data-part={s.id} className="jv-askpart">
      {hit}
    </g>
  );
}

/** Draws what a figure module returned. It never computes physics: shapes, zones and the handle all come from the figure. */
export default function FigureCanvas({ view, cues, zonesLive, onZone, drag, band, ask }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  const [touched, setTouched] = useState(false); // the "drag me" hint goes away after the first move
  const visible = view.shapes.filter((s) => !s.cue || cues.includes(s.cue));

  function xFromPointer(e: PointerEvent): number | null {
    const el = svgRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (!r.width) return null;
    return ((e.clientX - r.left) / r.width) * view.viewBox.w;
  }
  function move(e: PointerEvent) {
    if (!dragging.current || !drag?.live || !drag.map) return;
    const x = xFromPointer(e);
    if (x !== null) {
      setTouched(true);
      drag.onChange(valueAtX(drag.map, x, drag.spec));
    }
  }
  /** Anywhere on the picture starts a drag while the step is live: the candle follows the finger or the mouse. */
  function start(e: PointerEvent) {
    if (!drag?.live || !drag.map) return;
    if ((e.target as Element).closest?.(".jv-zone,.jv-askpart")) return;
    dragging.current = true;
    try {
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    } catch {
      /* not supported: the move still arrives while the pointer stays over the figure */
    }
    move(e);
  }
  function key(e: KeyboardEvent) {
    if (!drag?.live) return;
    const next = keyValue(drag.value, e.key, drag.spec);
    if (next !== null) {
      e.preventDefault();
      drag.onChange(next);
    }
  }
  const zoneKey = (id: string) => (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onZone(id);
    }
  };

  const h = view.handle;
  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${view.viewBox.w} ${view.viewBox.h}`}
      role="img"
      aria-label={copy(view.alt)}
      data-testid="jv-figure"
      className={drag?.live ? "jv-playing" : undefined}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={() => {
        dragging.current = false;
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
    >
      {band && drag?.map ? (
        <g aria-hidden="true">
          {(() => {
            const a = drag.map.x0 + ((band.from - drag.spec.min) / (drag.spec.max - drag.spec.min)) * (drag.map.x1 - drag.map.x0);
            const b = drag.map.x0 + ((band.to - drag.spec.min) / (drag.spec.max - drag.spec.min)) * (drag.map.x1 - drag.map.x0);
            return (
              <>
                <rect className="jv-band" x={Math.min(a, b)} y={view.viewBox.h * 0.2} width={Math.abs(b - a)} height={view.viewBox.h * 0.6} rx={4} />
              </>
            );
          })()}
        </g>
      ) : null}
      {visible.map((s) => (
        <ShapeEl key={s.id} s={s} />
      ))}
      {ask?.on
        ? visible
            .filter((s) => ask.askable(s.id))
            .map((s) => (
              <AskHit key={`ask-${s.id}`} s={s} picked={ask.picked === s.id} label={ask.label(s.id)} onPick={() => ask.onPart(s.id)} />
            ))
        : null}
      {zonesLive && !ask?.on
        ? view.zones.map((z) => (
            <g
              key={z.id}
              className="jv-zone"
              role="button"
              tabIndex={0}
              aria-label={copy(z.label)}
              data-zone={z.id}
              onClick={() => onZone(z.id)}
              onKeyDown={zoneKey(z.id)}
            >
              <rect className="jv-s-zone" x={z.x} y={z.y} width={z.w} height={z.h} rx={6} />
              <text x={z.x + z.w / 2} y={z.y + z.h / 2 + 4} textAnchor="middle">
                {copy(z.short ?? z.label)}
              </text>
            </g>
          ))
        : null}
      {h && drag && drag.live ? (
        <g
          className="jv-drag"
          role="slider"
          tabIndex={0}
          aria-label={copy(drag.spec.label)}
          aria-valuemin={drag.spec.min}
          aria-valuemax={drag.spec.max}
          aria-valuenow={drag.value}
                    data-testid="jv-handle"
          onKeyDown={key}
        >
          <rect className="jv-hit" x={h.x - 10} y={h.y - 8} width={Math.max(h.w + 20, 44)} height={h.h + 16} rx={10} />
          <g className="jv-grab" aria-hidden="true" transform={`translate(${h.x + h.w / 2} ${h.y + h.h + 10})`}>
            <path d="M-14,0 l6,-5 v3.5 h16 v-3.5 l6,5 l-6,5 v-3.5 h-16 v3.5z" />
          </g>
        </g>
      ) : null}
      {h && drag && drag.live && !touched ? (
        <text className="jv-dragtip" x={h.x + h.w / 2} y={h.y + h.h + 34} textAnchor="middle" aria-hidden="true">
          {copy({ key: "ui.drag.tip" })}
        </text>
      ) : null}
      {view.note ? (
        <text className="jv-fnote" x={view.viewBox.w / 2} y={16} textAnchor="middle">
          {copy(view.note)}
        </text>
      ) : null}
    </svg>
  );
}

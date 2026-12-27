"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { copy } from "@/lib/jarvis/copy";
import { fitLabel } from "@/lib/jarvis/figures/fit";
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
  const cls = s.style === "image" || s.style === "virtualImage" || s.style === "guess" ? `jv-s-${s.style}` : "jv-s-object";
  return (
    <g transform={`translate(${s.x} ${s.y}) scale(1 ${sign})`} className={s.faded ? "jv-faded" : undefined}>
      <rect className={cls} x={-4} y={-h} width={8} height={h} rx={1} />
      <line className="jv-wick" x1={0} y1={-h} x2={0} y2={-h - 3} />
      <path className="jv-flame" d={`M0,${-h - 3} c-4,-5 -3,-9 0,-13 c3,4 4,8 0,13z`} />
    </g>
  );
}

/** Where a shape is, as one point: the guide cursor flies there when the shape appears. */
function shapeCenter(s: Shape): [number, number] | null {
  switch (s.t) {
    case "line":
      return [(s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2];
    case "poly":
      return s.points.length ? [s.points.reduce((a, p) => a + p[0], 0) / s.points.length, s.points.reduce((a, p) => a + p[1], 0) / s.points.length] : null;
    case "circle":
      return [s.cx, s.cy];
    case "rect":
      return [s.x + s.w / 2, s.y + s.h / 2];
    case "text":
      return [s.x, s.y - 4];
    case "object":
      return [s.x, s.y - Math.abs(s.h) / 2];
    default:
      return null; // paths are skipped (their centre is not known without measuring)
  }
}

/** Where the guide points: the lower-right corner of everything that just appeared, so it never covers the words. */
function centerOf(shapes: Shape[]): { x: number; y: number } | null {
  let x2 = -Infinity;
  let y2 = -Infinity;
  for (const s of shapes) {
    if (s.t === "rect") {
      x2 = Math.max(x2, s.x + s.w - 6);
      y2 = Math.max(y2, s.y + s.h - 4);
      continue;
    }
    const c = shapeCenter(s);
    if (!c) continue;
    x2 = Math.max(x2, c[0] + 10);
    y2 = Math.max(y2, c[1] + 8);
  }
  return Number.isFinite(x2) ? { x: x2, y: y2 } : null;
}

function ShapeEl({ s }: { s: Shape }) {
  const dashed = "dashed" in s && s.dashed;
  const cls = `jv-s-${s.style} jv-appear${dashed ? "" : " jv-draw"}`;
  const dash = dashed ? "5 4" : undefined;
  switch (s.t) {
    case "line":
      return <line className={cls} pathLength={1} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} strokeDasharray={dash} />;
    case "poly":
      return <polyline className={cls} pathLength={1} points={s.points.map((p) => p.join(",")).join(" ")} strokeDasharray={dash} />;
    case "path":
      return <path className={cls} pathLength={1} d={s.d} strokeDasharray={dash} />;
    case "circle":
      return <circle className={`jv-s-${s.style} jv-appear`} cx={s.cx} cy={s.cy} r={s.r} />;
    case "rect":
      return <rect className={`jv-s-${s.style} jv-appear`} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} />;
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

/** A zone's short label, split over two lines and shrunk a little when it would be wider than its box (never cut, never over the edge). */
function ZoneText({ z, text }: { z: { x: number; y: number; w: number; h: number }; text: string }) {
  const fit = fitLabel(text, z.w);
  const lh = fit.size * 1.15;
  const first = z.y + z.h / 2 - ((fit.lines.length - 1) * lh) / 2 + fit.size * 0.35;
  const cx = z.x + z.w / 2;
  return (
    <text x={cx} y={first} textAnchor="middle" style={{ fontSize: fit.size }}>
      {fit.lines.map((line, i) => (
        <tspan key={i} x={cx} dy={i === 0 ? 0 : lh}>
          {line}
        </tspan>
      ))}
    </text>
  );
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
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null); // the guide: flies to each new part as it appears
  const [cursorIdle, setCursorIdle] = useState(false); // it fades away a moment after pointing
  const seenCues = useRef<string[]>(cues);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
  }, []);
  const [touched, setTouched] = useState(false); // the "drag me" hint goes away after the first move
  const visible = view.shapes.filter((s) => !s.cue || cues.includes(s.cue));

  useEffect(() => {
    const before = seenCues.current;
    seenCues.current = cues;
    if (cues.length < before.length) return setCursor(null); // a new lesson started
    const added = cues.filter((c) => !before.includes(c));
    if (!added.length) return;
    const target = centerOf(view.shapes.filter((s) => s.cue && added.includes(s.cue)));
    if (target) {
      setCursor(target);
      setCursorIdle(false);
      if (idleTimer.current) clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(() => setCursorIdle(true), 3200);
    }
    // the guide follows the cues, not every redraw
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cues]);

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
      role="group" // a group, not an image: it holds focusable parts (zones, the draggable handle), which an img may not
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
              <ZoneText z={z} text={copy(z.short ?? z.label)} />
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
      {cursor && !drag?.live ? (
        <g className={`jv-cursor${cursorIdle ? " idle" : ""}`} style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }} aria-hidden="true" data-testid="jv-cursor">
          <path d="M0 -9 L2.4 -2.6 L9 0 L2.4 2.6 L0 9 L-2.4 2.6 L-9 0 L-2.4 -2.6 Z" />
        </g>
      ) : null}
      {view.note ? (
        <text className="jv-fnote" x={view.viewBox.w / 2} y={16} textAnchor="middle">
          {copy(view.note)}
        </text>
      ) : null}
    </svg>
  );
}

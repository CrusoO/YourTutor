"use client";

import { useRef, type KeyboardEvent, type PointerEvent } from "react";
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

/** Draws what a figure module returned. It never computes physics: shapes, zones and the handle all come from the figure. */
export default function FigureCanvas({ view, cues, zonesLive, onZone, drag, band }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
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
    if (x !== null) drag.onChange(valueAtX(drag.map, x, drag.spec));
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
    <svg ref={svgRef} viewBox={`0 0 ${view.viewBox.w} ${view.viewBox.h}`} role="img" aria-label={copy(view.alt)} data-testid="jv-figure">
      {band && drag?.map ? (
        <g aria-hidden="true">
          {(() => {
            const a = drag.map.x0 + ((band.from - drag.spec.min) / (drag.spec.max - drag.spec.min)) * (drag.map.x1 - drag.map.x0);
            const b = drag.map.x0 + ((band.to - drag.spec.min) / (drag.spec.max - drag.spec.min)) * (drag.map.x1 - drag.map.x0);
            return (
              <>
                <rect className="jv-band" x={Math.min(a, b)} y={view.viewBox.h * 0.2} width={Math.abs(b - a)} height={view.viewBox.h * 0.6} rx={4} />
                <text className="jv-fnote" x={(a + b) / 2} y={view.viewBox.h * 0.2 - 4} textAnchor="middle">
                  {copy({ key: "ui.figure.band" })}
                </text>
              </>
            );
          })()}
        </g>
      ) : null}
      {visible.map((s) => (
        <ShapeEl key={s.id} s={s} />
      ))}
      {zonesLive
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
              <text x={z.x + z.w / 2} y={z.y + z.h / 2 + 3} textAnchor="middle">
                {copy(z.label)}
              </text>
            </g>
          ))
        : null}
      {h && drag ? (
        <g
          className={drag.live ? "jv-drag" : undefined}
          role="slider"
          tabIndex={drag.live ? 0 : -1}
          aria-label={copy(drag.spec.label)}
          aria-valuemin={drag.spec.min}
          aria-valuemax={drag.spec.max}
          aria-valuenow={drag.value}
          aria-disabled={!drag.live}
          data-testid="jv-handle"
          onKeyDown={key}
          onPointerDown={(e) => {
            if (!drag.live) return;
            dragging.current = true;
            try {
              (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
            } catch {
              /* not supported: the move still arrives while the pointer stays over the figure */
            }
            move(e);
          }}
          onPointerMove={move}
          onPointerUp={() => {
            dragging.current = false;
          }}
          onPointerCancel={() => {
            dragging.current = false;
          }}
        >
          <rect className="jv-hit" x={h.x} y={h.y} width={h.w} height={h.h} />
          {drag.live ? (
            <text className="jv-dragtxt" x={h.x + h.w / 2} y={h.y + h.h + 12} textAnchor="middle">
              {"< >"}
            </text>
          ) : null}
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

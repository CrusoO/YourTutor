"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { copy } from "@/lib/jarvis/copy";

/**
 * The whiteboard: a plain drawing surface in the stage. The learner writes or draws with a pen (four colours) and can erase, undo or clear.
 * Nothing is sent anywhere and nothing is stored: it lives on this screen only. Strokes are kept as shares of the board's size, so the
 * drawing keeps its shape when the panel is resized. (Brownie showing steps on it is a later step: it would add strokes here.)
 */
type Pt = [number, number];
interface Stroke {
  color: string;
  width: number;
  erase: boolean;
  pts: Pt[];
}
const COLORS = ["ink", "blue", "red", "green"] as const;
type ColorName = (typeof COLORS)[number];
const FIXED: Record<Exclude<ColorName, "ink" | "blue">, string> = { red: "#E5483A", green: "#2FA04A" };

function colourOf(name: ColorName, el: HTMLElement): string {
  const cs = getComputedStyle(el);
  if (name === "ink") return cs.color;
  if (name === "blue") return cs.getPropertyValue("--c-accent").trim() || "#2A5CAA";
  return FIXED[name];
}

export interface BoardNotes {
  lines: Array<{ text: string; math?: string }>;
  shown: number;
  answers: string[];
  showAnswer: boolean;
}

export default function WhiteBoard({ notes }: { notes?: BoardNotes }) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const live = useRef<Stroke | null>(null);
  const [tool, setTool] = useState<"pen" | "eraser">("pen");
  const [color, setColor] = useState<ColorName>("ink");
  const [count, setCount] = useState(0); // how many strokes, so the buttons know when undo and clear can work

  const paint = useCallback(() => {
    const c = canvas.current;
    const host = wrap.current;
    if (!c || !host) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const s of [...strokes.current, ...(live.current ? [live.current] : [])]) {
      if (!s.pts.length) continue;
      ctx.globalCompositeOperation = s.erase ? "destination-out" : "source-over";
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * c.width, y * c.height) : ctx.moveTo(x * c.width, y * c.height)));
      if (s.pts.length === 1) ctx.lineTo(s.pts[0]![0] * c.width + 0.1, s.pts[0]![1] * c.height);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  }, []);

  useEffect(() => {
    const host = wrap.current;
    const c = canvas.current;
    if (!host || !c) return;
    const fit = () => {
      const r = host.getBoundingClientRect();
      c.width = Math.max(1, Math.round(r.width));
      c.height = Math.max(1, Math.round(r.height));
      paint();
    };
    fit();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(fit) : null;
    ro?.observe(host);
    return () => ro?.disconnect();
  }, [paint]);

  const at = (e: React.PointerEvent): Pt => {
    const r = canvas.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };
  const down = (e: React.PointerEvent) => {
    if (!canvas.current || !wrap.current) return;
    canvas.current.setPointerCapture(e.pointerId);
    live.current = { color: colourOf(color, wrap.current), width: tool === "eraser" ? 22 : 3.5, erase: tool === "eraser", pts: [at(e)] };
    paint();
  };
  const move = (e: React.PointerEvent) => {
    if (!live.current) return;
    live.current.pts.push(at(e));
    paint();
  };
  const up = () => {
    if (!live.current) return;
    strokes.current.push(live.current);
    live.current = null;
    setCount(strokes.current.length);
    paint();
  };
  const undo = () => {
    strokes.current.pop();
    setCount(strokes.current.length);
    paint();
  };
  const clear = () => {
    strokes.current = [];
    setCount(0);
    paint();
  };

  return (
    <div className="jv-wb" data-testid="jv-whiteboard">
      <div className="jv-wb-tools" role="toolbar" aria-label={copy({ key: "ui.board.tools" })}>
        <button type="button" className={tool === "pen" ? "on" : ""} aria-pressed={tool === "pen"} onClick={() => setTool("pen")}>
          {copy({ key: "ui.board.pen" })}
        </button>
        <button type="button" className={tool === "eraser" ? "on" : ""} aria-pressed={tool === "eraser"} onClick={() => setTool("eraser")}>
          {copy({ key: "ui.board.eraser" })}
        </button>
        <span className="jv-wb-colors" role="group" aria-label={copy({ key: "ui.board.colors" })}>
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`jv-wb-sw sw-${c}${color === c && tool === "pen" ? " on" : ""}`}
              aria-label={copy({ key: `ui.board.color.${c}` })}
              aria-pressed={color === c}
              onClick={() => {
                setColor(c);
                setTool("pen");
              }}
            />
          ))}
        </span>
        <span className="jv-wb-fill" />
        <button type="button" onClick={undo} disabled={!count}>
          {copy({ key: "ui.board.undo" })}
        </button>
        <button type="button" onClick={clear} disabled={!count}>
          {copy({ key: "ui.board.clear" })}
        </button>
      </div>
      <div className="jv-wb-surface" ref={wrap}>
        <canvas ref={canvas} className="jv-wb-canvas" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label={copy({ key: "ui.board.alt" })} role="img" />
        {notes && notes.shown > 0 ? (
          <div className="jv-wb-notes" data-testid="jv-wb-notes" aria-live="polite">
            <p className="jv-wb-ntitle">{copy({ key: "ui.board.steps" })}</p>
            <ol>
              {notes.lines.slice(0, notes.shown).map((l, i) => (
                <li key={i} className={i === notes.shown - 1 ? "now" : ""}>
                  <span>{l.text}</span>
                  {l.math ? <code>{l.math}</code> : null}
                </li>
              ))}
            </ol>
            {notes.showAnswer && notes.answers.length ? (
              <p className="jv-wb-answer">
                <b>{copy({ key: "ui.board.answer" })}:</b> {notes.answers.join("  ·  ")}
              </p>
            ) : null}
          </div>
        ) : null}
        {!count && !live.current && !(notes && notes.shown > 0) ? <p className="jv-wb-hint">{copy({ key: "ui.stage.board.hint" })}</p> : null}
      </div>
    </div>
  );
}

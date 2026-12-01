"use client";

import type { Emotion } from "@/lib/jarvis/ui/emotion";
import { PX_COLORS, pawCells, pixelAvatar, runs, type Cell } from "@/lib/jarvis/ui/pixel-avatar";

/**
 * Brownie, drawn as pixel art from the design mock (see ui/pixel-avatar.ts): a blocky white head with blue eyes that peeks over the
 * composer with a paw on each side, and a small round face for beside a message. The face changes with what Brownie is doing
 * (see ui/emotion.ts). Our own drawing in squares; no picture file. Layers: "back" is the head (drawn behind the box it peeks over),
 * "front" the paws (drawn in front of it), "mini" the small face, "all" the head and paws together.
 */
function Squares({ cells }: { cells: readonly Cell[] }) {
  return (
    <>
      {runs(cells).map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.w} height="1" fill={PX_COLORS[r.c]} />
      ))}
    </>
  );
}

export default function BrownieFace({ emotion = "neutral", wave = false, layer = "all" }: { emotion?: Emotion; wave?: boolean; layer?: "all" | "back" | "front" | "mini" }) {
  const art = pixelAvatar(layer === "mini" ? "mini" : "peek", emotion);
  const body = art.cells.filter((c) => !art.faceCells.some((f) => f.x === c.x && f.y === c.y));
  const viewBox = layer === "mini" ? `0 0 ${art.w} ${art.h}` : `-2 0 ${art.w + 4} ${art.h}`;
  return (
    <div className={`jv-avatar face e-${emotion}${wave ? " hello" : ""}${layer === "all" ? "" : ` ${layer}`}`} data-emotion={emotion} aria-hidden="true">
      <svg viewBox={viewBox} shapeRendering="crispEdges" focusable="false">
        {layer !== "front" ? (
          <>
            <g className="av-body">
              <Squares cells={body} />
            </g>
            <g className="av-eyes">
              <Squares cells={art.faceCells} />
            </g>
          </>
        ) : null}
        {layer === "front" || layer === "all" ? (
          <g className="av-hand">
            <Squares cells={pawCells()} />
          </g>
        ) : null}
      </svg>
    </div>
  );
}

"use client";

import type { ReactNode } from "react";
import type { Emotion } from "@/lib/jarvis/ui/emotion";
import BrownieFace from "./BrownieFace";

/**
 * Brownie peeking over the top edge of the box it wraps (the composer), its paws gripping the edge. The body is drawn behind the box and
 * the paws in front of it, so the box sits between them.
 */
export default function BrownieHang({ emotion, children }: { emotion: Emotion; children: ReactNode }) {
  return (
    <div className="jv-hang" data-testid="jv-hang">
      <BrownieFace emotion={emotion} layer="back" />
      {children}
      <BrownieFace emotion={emotion} layer="front" />
    </div>
  );
}

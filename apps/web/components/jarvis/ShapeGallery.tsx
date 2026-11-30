"use client";

import { useMemo, useState } from "react";
import BrownieFace from "@/components/jarvis/BrownieFace";
import Scene3D from "@/components/jarvis/Scene3D";
import type { Emotion } from "@/lib/jarvis/ui/emotion";
import { JARVIS_CSS } from "@/lib/jarvis/ui/css";
import { dynamicText } from "@/lib/jarvis/scene/author";
import { cueMap } from "@/lib/jarvis/scene/render";
import { SHAPE_EXAMPLES } from "@/lib/jarvis/scene/shape/examples";
import { declaredParts } from "@/lib/jarvis/scene/shape/validate";
import type { Object3DScene } from "@/lib/jarvis/scene/types";

const FACES: Emotion[] = ["neutral", "happy", "listening", "thinking", "speaking", "surprised", "curious", "sleepy", "proud", "oops"];
const nice = (id: string) => id.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

/** A page to look at the shape language's example objects in the 3D viewer. For people building the language, not for learners. */
export default function ShapeGallery() {
  const [i, setI] = useState(0);
  const [reveal, setReveal] = useState(true);
  const ex = SHAPE_EXAMPLES[i];
  const scene = useMemo<Object3DScene>(() => {
    const t = dynamicText(`gallery${i}`);
    const parts = declaredParts(ex.spec);
    return {
      id: `gallery${i}`,
      subject: "gallery",
      topic: ex.id,
      concept: "object3d",
      objectId: `shape:${ex.id}`,
      shape: ex.spec,
      provenance: "unreviewed",
      title: t(ex.spec.name ?? ex.id),
      parts: parts.map((p) => ({ id: p, label: t(nice(p)), meaning: t(`${nice(p)} of the ${ex.id}.`) })),
      beats: parts.map((p) => ({ say: t(`This is the ${nice(p)}.`), reveals: [p] })),
    };
  }, [i, ex]);
  const cues = reveal ? Object.values(cueMap(scene)) : [];
  return (
    <main className="jv" style={{ padding: 16, maxWidth: 900, margin: "0 auto" }}>
      <style>{JARVIS_CSS}</style>
      <style>{".face-cell .jv-avatar{position:static;margin:0 auto 4px}"}</style>
      <h2>Brownie&apos;s faces</h2>
      <div style={{ display: "flex", gap: 24, flexWrap: "wrap", margin: "8px 0 28px" }} data-testid="face-gallery">
        {FACES.map((e) => (
          <div key={e} className="face-cell" style={{ width: 132, textAlign: "center" }}>
            <BrownieFace emotion={e} />
            <small>{e}</small>
          </div>
        ))}
      </div>
      <h1>Shape language gallery</h1>
      <p>{ex.note}</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {SHAPE_EXAMPLES.map((e, n) => (
          <button key={e.id} type="button" style={{ width: "auto", padding: "6px 12px", fontWeight: n === i ? 700 : 400 }} aria-pressed={n === i} onClick={() => setI(n)} data-testid={`pick-${e.id}`}>
            {e.id}
          </button>
        ))}
        <button type="button" style={{ width: "auto", padding: "6px 12px" }} onClick={() => setReveal(!reveal)}>
          {reveal ? "Hide parts" : "Show parts"}
        </button>
      </div>
      <div style={{ height: 460 }} data-testid="shape-stage">
        <Scene3D key={scene.id} scene={scene} cues={cues} ask={{ on: false, picked: null, onPart: () => undefined }} fallback={<p>No 3D on this device.</p>} />
      </div>
    </main>
  );
}

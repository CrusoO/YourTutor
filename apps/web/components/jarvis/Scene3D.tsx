"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { copy } from "@/lib/jarvis/copy";
import { objectById } from "@/lib/jarvis/scene/objects";
import { proceduralById } from "@/lib/jarvis/scene/objects-procedural";
import { cueMap } from "@/lib/jarvis/scene/render";
import type { Object3DScene } from "@/lib/jarvis/scene/types";
import { buildObject, disposeObject, readPalette, type BuiltObject } from "@/lib/jarvis/scene/three-build";
import { buildShapeObject, roleColor } from "@/lib/jarvis/scene/three-shape";
import { SPEED, flowAt, newLog, noteBeat, noteWant, stateAt, type V3 } from "@/lib/jarvis/scene/timeline";

/** True when this browser can make a WebGL context (some cannot, and some low-end devices refuse). */
export function webglAvailable(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

interface Props {
  scene: Object3DScene;
  /** Cues turned on so far (one per beat); each part grows in when its beat's cue appears. */
  cues: string[];
  ask: { on: boolean; picked: string | null; onPart: (partId: string) => void };
  /** Brownie points at a part: the guide spark flies to it. `n` changes for each new request, so the same part can be pointed at twice. */
  pointAt?: { id: string; n: number } | null;
  /** How the learner (or Brownie, on request) wants the picture: turning by itself or still, how far in, name tags on or off. */
  view?: { spin: boolean; zoom: number; labels: boolean; yaw?: number; pitch?: number };
  /** The colour of each part, once built, so the words in the chat can be shown in the colour of what they name. */
  onColors?: (colors: Record<string, string>) => void;
  /** What to show when WebGL is not available or the 3D library could not load: the flat labelled diagram. */
  fallback: ReactNode;
}

const REDUCED = () => {
  try {
    return document.documentElement.dataset.motion === "reduce" || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
};

/**
 * A 3D object from the part library: parts grow in with the beats, labels pin to them, a guide spark flies to each new part,
 * the learner drags to turn it, taps a part (in ask mode) to hear about it, and can cut it open. Three.js is loaded only now.
 * Anything that goes wrong (no WebGL, the library will not load) quietly shows the flat diagram instead.
 */
export default function Scene3D({ scene, cues, ask, pointAt, view, fallback, onColors }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"checking" | "3d" | "flat">("checking");
  const [cut, setCut] = useState(false);
  const cuesRef = useRef(cues);
  const askRef = useRef(ask);
  const onColorsRef = useRef(onColors);
  onColorsRef.current = onColors;
  const cutRef = useRef(cut);
  cuesRef.current = cues;
  askRef.current = ask;
  const pointRef = useRef(pointAt ?? null);
  pointRef.current = pointAt ?? null;
  const viewRef = useRef(view ?? { spin: true, zoom: 1, labels: true });
  viewRef.current = view ?? { spin: true, zoom: 1, labels: true };
  cutRef.current = cut;
  const proc = scene.shape ? undefined : proceduralById(scene.objectId);
  const def = scene.shape || proc ? undefined : objectById(scene.objectId);
  const shape = scene.shape;
  const startView: [number, number] = def?.view ?? proc?.view ?? [-25, 14];

  useEffect(() => {
    if ((!def && !shape && !proc) || !webglAvailable()) return setMode("flat");
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    let stop = () => undefined as void;

    (async () => {
      let three: typeof import("three");
      try {
        three = await import("three");
      } catch {
        if (!cancelled) setMode("flat");
        return;
      }
      if (cancelled || (!def && !shape && !proc)) return;
      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new three.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        if (!cancelled) setMode("flat");
        return;
      }
      setMode("3d");
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.localClippingEnabled = true;
      const canvas = renderer.domElement;
      canvas.className = "jv-3d-canvas";
      host.prepend(canvas);

      const palette = readPalette(host);
      const built: BuiltObject = shape ? buildShapeObject(three, shape, palette) : proc ? proc.build(three, palette) : buildObject(three, def!, palette);
      const sceneT = new three.Scene();
      // a small studio: soft sky light, a warm key, a cool fill and a rim from behind, plus a room reflection for the glossy surfaces
      sceneT.add(new three.HemisphereLight(0xffffff, 0x556070, 0.55));
      const sun = new three.DirectionalLight(0xfff0e0, 1.9);
      sun.position.set(4, 6, 5);
      const fillL = new three.DirectionalLight(0xbfd4ff, 0.55);
      fillL.position.set(-5, 1, 3);
      const rimL = new three.DirectionalLight(0xffffff, 0.9);
      rimL.position.set(0, 3, -5);
      sceneT.add(sun, fillL, rimL);
      try {
        const { RoomEnvironment } = await import("three/examples/jsm/environments/RoomEnvironment.js");
        const pmrem = new three.PMREMGenerator(renderer);
        sceneT.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        sceneT.environmentIntensity = 0.5;
        pmrem.dispose();
      } catch {
        /* no reflection: the lights alone still light the object */
      }
      if (cancelled) {
        disposeObject(built);
        renderer.dispose();
        canvas.remove();
        return;
      }
      // The object turns about its own middle, and the camera looks at that middle, so a tall or off-centre object is framed properly.
      const box = new three.Box3().setFromObject(built.root);
      const centre = box.getCenter(new three.Vector3());
      const radius = box.getBoundingSphere(new three.Sphere()).radius || 3;
      built.root.position.copy(centre).negate();
      const pivot = new three.Group();
      pivot.add(built.root);
      pivot.rotation.set((startView[1] * Math.PI) / 180, (startView[0] * Math.PI) / 180, 0);
      sceneT.add(pivot);

      const camera = new three.PerspectiveCamera(40, 1, 0.1, 200);
      camera.position.set(0, 0, (radius / Math.sin((camera.fov * Math.PI) / 360)) * 0.85); // close enough to fill the frame
      camera.lookAt(0, 0, 0);

      const cueFor = cueMap(scene);
      const shown = new Map<string, number>();
      for (const id of built.parts.keys()) shown.set(id, 0);
      const pins = new Map<string, HTMLButtonElement>();
      const colours: Record<string, string> = {};
      for (const part of scene.parts) {
        if (!built.parts.has(part.id)) continue;
        const pin = document.createElement("button");
        pin.type = "button";
        pin.className = "jv-pin3d";
        pin.textContent = copy(part.label);
        pin.tabIndex = -1;
        let colour = "";
        built.parts.get(part.id)?.group.traverse((n) => {
          const m = n as import("three").Mesh;
          const mat = m.isMesh ? (m.material as { color?: import("three").Color }) : null;
          if (!colour && mat?.color) colour = `#${mat.color.getHexString()}`;
        });
        if (colour) {
          pin.style.setProperty("--pin-c", colour);
          colours[part.id] = colour;
        }
        pin.addEventListener("click", () => askRef.current.on && askRef.current.onPart(part.id));
        host.appendChild(pin);
        pins.set(part.id, pin);
      }
      onColorsRef.current?.(colours);
      const spark = document.createElement("div");
      spark.className = "jv-cursor3d";
      spark.setAttribute("aria-hidden", "true");
      // a ring that pulses on the spot, an arrow pointing at it, and the part's name, so "here" is never a guess
      spark.innerHTML =
        '<span class="jv-ring"></span><svg class="jv-arrow" viewBox="0 0 30 30" width="30" height="30"><path d="M2 2 L26 12 L15 15 L12 26 Z"/></svg><span class="jv-cursor-label"></span>';
      const sparkLabel = spark.querySelector(".jv-cursor-label") as HTMLElement;
      host.appendChild(spark);

      let lastCues: string[] = [];
      let lastPoint = -1;
      // what the object does while the current beat is spoken (see Action in the scene types)
      let actBeat = -2;
      let flows: Array<{ group: import("three").Group; curve: import("three").CatmullRomCurve3; speed: number; via: string[]; n: number }> = [];
      const clearFlows = () => {
        for (const f of flows) {
          built.root.remove(f.group);
          f.group.traverse((o) => {
            const m = o as import("three").Mesh;
            m.geometry?.dispose();
            (m.material as import("three").Material | undefined)?.dispose();
          });
        }
        flows = [];
      };
      const startFlows = (beat: number) => {
        clearFlows();
        for (const a of scene.beats[beat]?.acts ?? []) {
          if (a.kind !== "flow" || !a.via) continue;
          const pts = a.via.map((id) => built.parts.get(id)?.anchor).filter((v): v is import("three").Vector3 => !!v).map((v) => v.clone());
          if (pts.length < 2) continue;
          const group = new three.Group();
          const n = 12;
          const colour = new three.Color(roleColor(a.tone ?? "danger", palette));
          for (let i = 0; i < n; i++) {
            const dot = new three.Mesh(
              new three.SphereGeometry(radius * 0.04, 10, 8),
              new three.MeshBasicMaterial({ color: colour, depthTest: false, transparent: true, opacity: 0.95 }),
            );
            dot.renderOrder = 10; // drawn over the surface, so the flow can be seen inside a solid part
            group.add(dot);
          }
          built.root.add(group);
          flows.push({ group, curve: new three.CatmullRomCurve3(pts), speed: SPEED[a.speed ?? "normal"], via: a.via, n });
        }
      };
      let yawDone = 0; // how much of the asked-for turn and tip has been applied so far
      let pitchDone = 0;
      let sparkTimer: ReturnType<typeof setTimeout> | null = null;
      let pointedId: string | null = null; // the part Brownie is pointing at glows while the pointer is shown
      let w = 0;
      let h = 0;
      const resize = () => {
        w = host.clientWidth || 360;
        h = host.clientHeight || 260;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      resize();
      const ro = new ResizeObserver(resize);
      ro.observe(host);

      // dragging turns the object; a tap in ask mode asks about the part under the finger
      let down: { x: number; y: number; moved: number } | null = null;
      let lastDrag = -1e9;
      const ray = new three.Raycaster();
      const onDown = (e: PointerEvent) => {
        down = { x: e.clientX, y: e.clientY, moved: 0 };
        canvas.setPointerCapture?.(e.pointerId);
      };
      const onMove = (e: PointerEvent) => {
        if (!down) return;
        const dx = e.clientX - down.x;
        const dy = e.clientY - down.y;
        down.moved += Math.abs(dx) + Math.abs(dy);
        down.x = e.clientX;
        down.y = e.clientY;
        pivot.rotation.y += dx * 0.01;
        pivot.rotation.x = Math.max(-1.1, Math.min(1.1, pivot.rotation.x + dy * 0.01));
        lastDrag = performance.now();
      };
      const onUp = (e: PointerEvent) => {
        const d = down;
        down = null;
        if (!d || d.moved > 6 || !askRef.current.on) return;
        const r = canvas.getBoundingClientRect();
        ray.setFromCamera(new three.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
        const meshes: import("three").Object3D[] = [];
        for (const [id, p] of built.parts) if ((shown.get(id) ?? 0) > 0.5) p.group.traverse((n) => meshes.push(n));
        const hit = ray.intersectObjects(meshes, false).find((i) => i.object.userData.partId);
        if (hit) askRef.current.onPart(String(hit.object.userData.partId));
      };
      canvas.addEventListener("pointerdown", onDown);
      canvas.addEventListener("pointermove", onMove);
      canvas.addEventListener("pointerup", onUp);
      canvas.addEventListener("pointercancel", () => (down = null));

      const project = (v: import("three").Vector3) => {
        const p = v.clone().applyMatrix4(built.root.matrixWorld).project(camera);
        return { x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h, behind: p.z > 1 };
      };

      let raf = 0;
      let prev = performance.now();
      let appliedCut: boolean | null = null;
      // Everything the script does (grow-in, see-through, camera focus, spin, pulse, glow, slide, flow) is read from `stateAt`, a pure function
      // of this log and the clock (scene/timeline.ts). The viewer only notes what happened and when, so the same moment always looks the same.
      const log = newLog();
      const rootShift = built.root.position;
      const anchorsLocal = new Map<string, V3>([...built.parts].map(([id, p]) => [id, [p.anchor.x + rootShift.x, p.anchor.y + rootShift.y, p.anchor.z + rootShift.z] as V3]));
      const partIds = [...built.parts.keys()];
      let lastSpin = 0;
      const lookAt = new three.Vector3();
      const frame = (now: number) => {
        const dt = Math.min(0.05, (now - prev) / 1000); // only the idle turn (the viewer's own, not scripted) uses this
        prev = now;
        const secs = now / 1000;
        const reduced = REDUCED();
        log.reduced = reduced;

        // the cut: planes on or off for every material
        if (appliedCut !== cutRef.current) {
          appliedCut = cutRef.current;
          built.planes.length = 0;
          if (appliedCut) built.planes.push(built.cutPlane);
          built.root.traverse((n) => {
            const m = (n as import("three").Mesh).material as import("three").Material | undefined;
            if (m) m.needsUpdate = true;
          });
        }

        // note what is happening now: newly revealed parts, and the beat being spoken (the latest cue; its actions run until the next beat starts)
        const now3 = cuesRef.current;
        if (now3.length < lastCues.length) for (const id of partIds) noteWant(log, secs, id, false, true); // restarted: everything goes away at once
        const beatIdx = now3.reduce((m, c) => (/^b\d+$/.test(c) ? Math.max(m, Number(c.slice(1))) : m), -1);
        if (beatIdx !== actBeat) {
          actBeat = beatIdx;
          noteBeat(log, secs, beatIdx);
          startFlows(beatIdx);
        }
        for (const id of partIds) noteWant(log, secs, id, now3.includes(cueFor[id]));
        const st = stateAt(log, scene, partIds, anchorsLocal, secs);
        for (const [id, v] of st.shown) shown.set(id, v);
        const forceId = pointRef.current?.id; // a part Brownie points at is shown even if the lesson has not drawn it yet
        if (forceId && built.parts.has(forceId)) shown.set(forceId, 1);

        pivot.position.set(st.pivotLift[0] * radius, st.pivotLift[1] * radius, st.pivotLift[2] * radius);
        pivot.rotation.y += st.spin - lastSpin; // a scripted spin: the change since last frame, exact for any frame rate
        lastSpin = st.spin;
        // Brownie (or the learner) asked to turn or tip it: ease toward that angle, then stay there
        {
          const k = Math.min(1, dt * 6);
          const dy = ((viewRef.current.yaw ?? 0) * Math.PI) / 180 - yawDone;
          const dp = ((viewRef.current.pitch ?? 0) * Math.PI) / 180 - pitchDone;
          pivot.rotation.y += dy * k;
          pivot.rotation.x += dp * k;
          yawDone += dy * k;
          pitchDone += dp * k;
        }
        const pt = pointRef.current;
        if (pt && pt.n !== lastPoint && built.parts.has(pt.id)) {
          lastPoint = pt.n;
          spark.dataset.on = "1";
          spark.dataset.for = pt.id;
          sparkLabel.textContent = pins.get(pt.id)?.textContent ?? "";
          pointedId = pt.id;
          if (sparkTimer) clearTimeout(sparkTimer);
          sparkTimer = setTimeout(() => {
            spark.dataset.on = "0";
            pointedId = null;
          }, 10000);
        }
        const added = now3.filter((c) => !lastCues.includes(c));
        lastCues = now3;
        const target = [...built.parts.keys()].filter((id) => added.includes(cueFor[id]));
        if (target.length) {
          spark.dataset.on = "1";
          spark.dataset.for = target[target.length - 1];
          sparkLabel.textContent = "";
          pointedId = null;
          if (sparkTimer) clearTimeout(sparkTimer);
          sparkTimer = setTimeout(() => (spark.dataset.on = "0"), 3200);
        }

        // a slow turn once everything has appeared (never while it is being built, dragged, asked about, or when motion is reduced)
        const allIn = [...built.parts.keys()].every((id) => (shown.get(id) ?? 0) >= 1);
        if (allIn && viewRef.current.spin && !down && !reduced && !askRef.current.on && now - lastDrag > 4000) pivot.rotation.y += dt * 0.18;

        for (const [id, p] of built.parts) {
          const t = forceId && id === forceId ? 1 : (st.shown.get(id) ?? 0);
          const grow = t <= 0 ? 0.0001 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3);
          p.group.visible = t > 0.001;
          p.group.scale.setScalar(Math.max(0.0001, grow * (st.grow.get(id) ?? 1)));
          p.group.position.copy(p.anchor).multiplyScalar(1 - p.group.scale.x);
          const off = st.lift.get(id);
          if (off) p.group.position.add(new three.Vector3(off[0] * radius, off[1] * radius, off[2] * radius));
          const picked = askRef.current.picked === id;
          const glowNow = st.lit.get(id);
          const seeNow = st.see.get(id) ?? 1; // see-through while x-rayed, faded back while another part is in focus
          p.group.traverse((n) => {
            const m = (n as import("three").Mesh).material as import("three").MeshStandardMaterial | undefined;
            if (!m) return;
            if (m.userData.baseOpacity === undefined) {
              m.userData.baseOpacity = m.opacity;
              m.userData.baseTransparent = m.transparent;
              m.userData.baseDepthWrite = m.depthWrite;
            }
            const fading = seeNow < 0.995;
            if (m.transparent !== (fading || m.userData.baseTransparent)) {
              m.transparent = fading || m.userData.baseTransparent;
              m.needsUpdate = true;
            }
            m.opacity = m.userData.baseOpacity * seeNow;
            m.depthWrite = m.userData.baseDepthWrite && seeNow > 0.9;
            if (!("emissive" in m)) return;
            if (picked) {
              m.emissive.setHex(0x335599);
              m.emissiveIntensity = 0.9;
            } else if (pointedId === id) {
              m.emissive.setHex(0xffb020);
              m.emissiveIntensity = 0.55;
            } else if (glowNow) {
              m.emissive.set(roleColor(glowNow.tone as Parameters<typeof roleColor>[0], palette));
              m.emissiveIntensity = 0.15 + 0.75 * glowNow.k;
            } else {
              m.emissive.setHex(m.userData.baseEmissive ?? 0);
              m.emissiveIntensity = m.userData.baseEmissiveIntensity ?? 1;
            }
          });
        }
        for (const f of flows) {
          const live = f.via.every((id) => (shown.get(id) ?? 0) >= 0.6);
          f.group.visible = live;
          if (!live) continue;
          f.group.children.forEach((dot, i) => dot.position.copy(f.curve.getPointAt(flowAt(st.local, f.speed, i, f.n))));
        }
        pivot.updateMatrixWorld(true);

        // focus: the camera drifts toward the part and zooms in a little; with no focus it drifts back (both come from the script's state)
        lookAt.set(st.look[0], st.look[1], st.look[2]).applyQuaternion(pivot.quaternion).multiplyScalar(0.5);
        const wantZoom = st.zoom * viewRef.current.zoom; // the script's own zoom, times how far in the learner asked to be
        if (camera.zoom !== wantZoom) {
          camera.zoom = wantZoom;
          camera.updateProjectionMatrix();
        }
        camera.lookAt(lookAt);
        camera.updateMatrixWorld(true);

        for (const [id, pin] of pins) {
          const part = built.parts.get(id);
          const t = shown.get(id) ?? 0;
          if (!part || t < 0.6 || !viewRef.current.labels) {
            pin.style.opacity = "0";
            pin.style.pointerEvents = "none";
            continue;
          }
          const p = project(part.anchor);
          pin.style.opacity = p.behind ? "0" : "1";
          pin.style.pointerEvents = askRef.current.on ? "auto" : "none";
          pin.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, calc(-100% - 9px))`;
        }
        if (spark.dataset.for) {
          const part = built.parts.get(spark.dataset.for);
          if (part) {
            const p = project(part.anchor);
            spark.style.transform = `translate(${p.x}px, ${p.y}px)`;
          }
          spark.style.opacity = spark.dataset.on === "1" ? "1" : "0";
        }

        renderer.render(sceneT, camera);
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);

      stop = () => {
        cancelAnimationFrame(raf);
        if (sparkTimer) clearTimeout(sparkTimer);
        ro.disconnect();
        canvas.removeEventListener("pointerdown", onDown);
        canvas.removeEventListener("pointermove", onMove);
        canvas.removeEventListener("pointerup", onUp);
        clearFlows();
        pins.forEach((p) => p.remove());
        spark.remove();
        disposeObject(built);
        renderer.dispose();
        canvas.remove();
      };
    })();

    return () => {
      cancelled = true;
      stop();
    };
  }, [scene.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (mode === "flat") return <>{fallback}</>;
  const canCut = !!shape || (!!def && def.cut.at < 50);
  return (
    <div className="jv-3d" ref={hostRef} role="img" aria-label={copy({ key: "ui.scene3d.alt", params: { title: copy(scene.title) } })} data-testid="jv-figure3d" data-spin={view?.spin === false ? "0" : "1"} data-zoom={view?.zoom ?? 1} data-labels={view?.labels === false ? "0" : "1"} data-yaw={view?.yaw ?? 0} data-pitch={view?.pitch ?? 0}>
      {mode === "3d" ? (
        <div className="jv-3d-tools">
          <span className="jv-3d-hint">{copy({ key: "ui.scene3d.turn" })}</span>
          {canCut ? (
            <button type="button" className="jv-picbtn" aria-pressed={cut} onClick={() => setCut(!cut)}>
              {copy({ key: cut ? "ui.scene3d.uncut" : "ui.scene3d.cut" })}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

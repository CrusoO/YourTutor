"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { copy } from "@/lib/jarvis/copy";
import { objectById } from "@/lib/jarvis/scene/objects";
import { proceduralById } from "@/lib/jarvis/scene/objects-procedural";
import { cueMap } from "@/lib/jarvis/scene/render";
import type { Object3DScene } from "@/lib/jarvis/scene/types";
import { buildObject, disposeObject, readPalette, type BuiltObject } from "@/lib/jarvis/scene/three-build";
import { buildShapeObject, roleColor } from "@/lib/jarvis/scene/three-shape";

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
  /** What to show when WebGL is not available or the 3D library could not load: the flat labelled diagram. */
  fallback: ReactNode;
}

const SPEED = { slow: 0.6, normal: 1, fast: 1.7 } as const;
const AMOUNT = { small: 0.04, normal: 0.09, large: 0.17 } as const;
const DIRS = { up: [0, 1, 0], down: [0, -1, 0], left: [-1, 0, 0], right: [1, 0, 0] } as const;
/** 0 to 1 and back, smooth. */
const swing = (x: number) => 0.5 - 0.5 * Math.cos(x * Math.PI * 2);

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
export default function Scene3D({ scene, cues, ask, fallback }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"checking" | "3d" | "flat">("checking");
  const [cut, setCut] = useState(false);
  const cuesRef = useRef(cues);
  const askRef = useRef(ask);
  const cutRef = useRef(cut);
  cuesRef.current = cues;
  askRef.current = ask;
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
      for (const part of scene.parts) {
        if (!built.parts.has(part.id)) continue;
        const pin = document.createElement("button");
        pin.type = "button";
        pin.className = "jv-pin3d";
        pin.textContent = copy(part.label);
        pin.tabIndex = -1;
        pin.addEventListener("click", () => askRef.current.on && askRef.current.onPart(part.id));
        host.appendChild(pin);
        pins.set(part.id, pin);
      }
      const spark = document.createElement("div");
      spark.className = "jv-cursor3d";
      spark.setAttribute("aria-hidden", "true");
      spark.innerHTML = '<svg viewBox="-10 -10 20 20" width="20" height="20"><path d="M0 -9 L2.4 -2.6 L9 0 L2.4 2.6 L0 9 L-2.4 2.6 L-9 0 L-2.4 -2.6 Z"/></svg>';
      host.appendChild(spark);

      let lastCues: string[] = [];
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
      let sparkTimer: ReturnType<typeof setTimeout> | null = null;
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
      // see-through and camera focus: how see-through each part is now, how far the camera has moved in, and where it looks
      const seeThrough = new Map<string, number>();
      const lookAt = new three.Vector3();
      let zoom = 1;
      const frame = (now: number) => {
        const dt = Math.min(0.05, (now - prev) / 1000);
        prev = now;
        const reduced = REDUCED();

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

        // newly revealed parts: point the spark at the latest
        const now3 = cuesRef.current;
        if (now3.length < lastCues.length) for (const id of shown.keys()) shown.set(id, 0);
        // the beat being spoken now is the latest cue; its actions run until the next beat starts
        const beatIdx = now3.reduce((m, c) => (/^b\d+$/.test(c) ? Math.max(m, Number(c.slice(1))) : m), -1);
        if (beatIdx !== actBeat) {
          actBeat = beatIdx;
          startFlows(beatIdx);
        }
        const acts = reduced ? [] : (scene.beats[beatIdx]?.acts ?? []);
        const secs = now / 1000;
        const grow2 = new Map<string, number>();
        const lift = new Map<string, import("three").Vector3>();
        const lit = new Map<string, { k: number; tone: string }>();
        let xrayAll = false;
        const xrayParts = new Set<string>();
        let focusPart: string | null = null;
        pivot.position.set(0, 0, 0);
        for (const a of acts) {
          const sp = SPEED[a.speed ?? "normal"];
          const amt = AMOUNT[a.amount ?? "normal"];
          if (a.kind === "xray") {
            if (a.part) xrayParts.add(a.part);
            else xrayAll = true;
          } else if (a.kind === "focus" && a.part) focusPart = a.part;
          else if (a.kind === "pulse" && a.part) grow2.set(a.part, 1 + amt * swing(secs * 1.1 * sp));
          else if (a.kind === "glow" && a.part) lit.set(a.part, { k: 0.35 + 0.65 * swing(secs * 0.7 * sp), tone: a.tone ?? "warning" });
          else if (a.kind === "slide") {
            const d = DIRS[a.dir ?? "up"];
            const phase = (secs * 0.3 * sp) % 1;
            const dist = radius * amt * 5 * (a.repeat === "restart" ? phase * phase * 3.2 : swing(secs * 0.35 * sp)); // a launch speeds up, then starts again
            if (a.part) lift.set(a.part, new three.Vector3(d[0] * dist, d[1] * dist, d[2] * dist));
            else pivot.position.set(d[0] * dist, d[1] * dist, d[2] * dist);
          } else if (a.kind === "spin") pivot.rotation.y += dt * 0.9 * sp;
        }
        const added = now3.filter((c) => !lastCues.includes(c));
        lastCues = now3;
        const target = [...built.parts.keys()].filter((id) => added.includes(cueFor[id]));
        if (target.length) {
          spark.dataset.on = "1";
          spark.dataset.for = target[target.length - 1];
          if (sparkTimer) clearTimeout(sparkTimer);
          sparkTimer = setTimeout(() => (spark.dataset.on = "0"), 3200);
        }

        // a slow turn once everything has appeared (never while it is being built, dragged, asked about, or when motion is reduced)
        const allIn = [...built.parts.keys()].every((id) => (shown.get(id) ?? 0) >= 1);
        if (allIn && !down && !reduced && !askRef.current.on && now - lastDrag > 4000) pivot.rotation.y += dt * 0.18;

        for (const [id, p] of built.parts) {
          const want = now3.includes(cueFor[id]) ? 1 : 0;
          let t = shown.get(id) ?? 0;
          t = reduced ? want : t + Math.sign(want - t) * Math.min(Math.abs(want - t), dt * 2.4);
          shown.set(id, t);
          const grow = t <= 0 ? 0.0001 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3);
          p.group.visible = t > 0.001;
          p.group.scale.setScalar(Math.max(0.0001, grow * (grow2.get(id) ?? 1)));
          p.group.position.copy(p.anchor).multiplyScalar(1 - p.group.scale.x);
          const off = lift.get(id);
          if (off) p.group.position.add(off);
          const picked = askRef.current.picked === id;
          const glowNow = lit.get(id);
          // see-through while x-rayed, faded back while another part is in focus
          const wantSee = xrayAll || xrayParts.has(id) ? 0.24 : focusPart && focusPart !== id ? 0.3 : 1;
          const seeNow = (seeThrough.get(id) ?? 1) + (wantSee - (seeThrough.get(id) ?? 1)) * Math.min(1, dt * 6);
          seeThrough.set(id, seeNow);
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
          f.group.children.forEach((dot, i) => dot.position.copy(f.curve.getPointAt((secs * 0.22 * f.speed + i / f.n) % 1)));
        }
        pivot.updateMatrixWorld(true);

        // focus: the camera drifts toward the part and zooms in a little; with no focus it drifts back
        const fp = focusPart ? built.parts.get(focusPart) : undefined;
        const wantLook = fp ? fp.anchor.clone().applyMatrix4(built.root.matrixWorld).multiplyScalar(0.5) : new three.Vector3();
        lookAt.lerp(wantLook, Math.min(1, dt * 3));
        zoom += ((fp ? 1.4 : 1) - zoom) * Math.min(1, dt * 3);
        if (camera.zoom !== zoom) {
          camera.zoom = zoom;
          camera.updateProjectionMatrix();
        }
        camera.lookAt(lookAt);
        camera.updateMatrixWorld(true);

        for (const [id, pin] of pins) {
          const part = built.parts.get(id);
          const t = shown.get(id) ?? 0;
          if (!part || t < 0.6) {
            pin.style.opacity = "0";
            pin.style.pointerEvents = "none";
            continue;
          }
          const p = project(part.anchor);
          pin.style.opacity = p.behind ? "0" : "1";
          pin.style.pointerEvents = askRef.current.on ? "auto" : "none";
          pin.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
        }
        if (spark.dataset.for) {
          const part = built.parts.get(spark.dataset.for);
          if (part) {
            const p = project(part.anchor);
            spark.style.transform = `translate(${p.x + 10}px, ${p.y + 8}px)`;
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
    <div className="jv-3d" ref={hostRef} role="img" aria-label={copy({ key: "ui.scene3d.alt", params: { title: copy(scene.title) } })} data-testid="jv-figure3d">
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

import type * as T from "three";
import type { ObjectDef, Prim, Tone } from "./objects";

/**
 * Turns an object definition from the part library into Three.js meshes. Pure construction: no renderer, no DOM, so it can be
 * tested without a GPU. The page passes in the `three` module (it is loaded only when a 3D scene starts).
 */
export type Palette = Record<Tone, string>;

export const FALLBACK_PALETTE: Palette = {
  accent: "#3aa0ff",
  warning: "#f2b705",
  teal: "#2fb9a5",
  info: "#6aa6e8",
  danger: "#e0613f",
  neutral: "#8d94a3",
  metal: "#b8bec9",
  glass: "#cfe9ff",
};

/** The scene's colours from the app's own tokens, so 3D follows the light and dark themes. */
export function readPalette(el: Element): Palette {
  const css = getComputedStyle(el);
  const get = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    accent: get("--c-accent", FALLBACK_PALETTE.accent),
    warning: get("--c-warning", FALLBACK_PALETTE.warning),
    teal: get("--c-teal", FALLBACK_PALETTE.teal),
    info: get("--c-info", FALLBACK_PALETTE.info),
    danger: get("--c-danger", FALLBACK_PALETTE.danger),
    neutral: get("--c-neutral", FALLBACK_PALETTE.neutral),
    metal: FALLBACK_PALETTE.metal,
    glass: FALLBACK_PALETTE.glass,
  };
}

const rad = (d: number) => (d * Math.PI) / 180;

export function geometryFor(three: typeof T, p: Prim): T.BufferGeometry {
  const [a, b, c] = p.size;
  switch (p.kind) {
    case "box":
      return new three.BoxGeometry(a, b, c ?? a);
    case "cylinder":
      return new three.CylinderGeometry(a, a, b, 40);
    case "cone":
      return new three.CylinderGeometry(a * 0.6, a, b, 40); // a truncated cone: wide at the base
    case "sphere":
      // scaled to an ellipsoid by the mesh; a wedge is left out when asked, so nested spheres show their layers
      return p.wedge ? new three.SphereGeometry(1, 36, 24, 0, ((360 - p.wedge) * Math.PI) / 180) : new three.SphereGeometry(1, 36, 24);
    case "torus":
      return new three.TorusGeometry(a, b, 16, 48);
  }
}

export function materialFor(three: typeof T, p: Prim, palette: Palette, planes: T.Plane[]): T.MeshStandardMaterial {
  const opacity = p.opacity ?? 1;
  const color = new three.Color(palette[p.tone]);
  const m = new three.MeshPhysicalMaterial({
    color,
    roughness: p.tone === "metal" ? 0.3 : 0.5,
    metalness: p.tone === "metal" ? 0.85 : 0.06,
    clearcoat: p.tone === "metal" || p.tone === "glass" ? 0 : 0.25, // a soft sheen, so surfaces read as real material under the studio light
    clearcoatRoughness: 0.4,
    transparent: opacity < 1,
    opacity,
    side: opacity < 1 || p.wedge ? three.DoubleSide : three.FrontSide,
    depthWrite: opacity >= 0.6,
    clippingPlanes: planes,
  });
  if (p.glow) {
    m.emissive = color.clone();
    m.emissiveIntensity = 0.55;
  }
  m.userData.baseEmissive = m.emissive.getHex();
  m.userData.baseEmissiveIntensity = m.emissiveIntensity;
  return m;
}

export function meshFor(three: typeof T, p: Prim, palette: Palette, planes: T.Plane[], partId?: string): T.Mesh {
  const mesh = new three.Mesh(geometryFor(three, p), materialFor(three, p, palette, planes));
  mesh.position.set(...p.at);
  if (p.kind === "sphere") mesh.scale.set(p.size[0], p.size[1] ?? p.size[0], p.size[2] ?? p.size[0]);
  const [rx, ry, rz] = p.rot ?? [0, 0, 0];
  mesh.rotation.set(rad(rx), rad(ry), rad(rz));
  if (partId) mesh.userData.partId = partId;
  return mesh;
}

export interface BuiltObject {
  root: T.Group;
  base: T.Group;
  parts: Map<string, { group: T.Group; anchor: T.Vector3 }>;
  /** The plane that "cut it open" uses. Put it in `planes` to cut, empty `planes` to close. */
  cutPlane: T.Plane;
  planes: T.Plane[];
}

export function buildObject(three: typeof T, def: ObjectDef, palette: Palette): BuiltObject {
  const planes: T.Plane[] = [];
  const axis = new three.Vector3(def.cut.axis === "x" ? -1 : 0, def.cut.axis === "y" ? -1 : 0, def.cut.axis === "z" ? -1 : 0);
  const cutPlane = new three.Plane(axis, def.cut.at); // keeps what lies on the near side of `at`
  const root = new three.Group();
  const base = new three.Group();
  for (const p of def.base) base.add(meshFor(three, p, palette, planes));
  root.add(base);
  const parts = new Map<string, { group: T.Group; anchor: T.Vector3 }>();
  for (const part of def.parts) {
    const group = new three.Group();
    for (const p of part.prims) group.add(meshFor(three, p, palette, planes, part.id));
    root.add(group);
    parts.set(part.id, { group, anchor: new three.Vector3(...part.anchor) });
  }
  return { root, base, parts, cutPlane, planes };
}

/** Frees everything an object holds on the GPU. */
export function disposeObject(obj: BuiltObject): void {
  obj.root.traverse((node) => {
    const mesh = node as T.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material as T.Material | T.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else mat?.dispose();
  });
}

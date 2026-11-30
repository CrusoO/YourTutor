import type { ObjectDef, ObjectPart, Prim, PrimKind, Tone } from "./objects";

/**
 * More 3D objects for the part library. Same rule as objects.ts: simple shapes only, placed here by hand or by a small loop
 * (a helix is a loop, not a model's guess). Nothing a model writes ever becomes geometry.
 */
type V3 = [number, number, number];
const P = (kind: PrimKind, at: V3, size: number[], tone: Tone, extra: Partial<Prim> = {}): Prim => ({ kind, at, size, tone, ...extra });
const rad = (d: number) => (d * Math.PI) / 180;
const round = (n: number) => Math.round(n * 1000) / 1000;
const NO_CUT = { axis: "z" as const, at: 99 }; // nothing to cut open

/** Layers of the Earth: nested spheres, each with a wedge taken out so the layers show. */
const earth: ObjectDef = {
  id: "earth",
  cut: NO_CUT,
  view: [-25, 18],
  base: [],
  parts: [
    { id: "crust", anchor: [1.6, 1.5, 0.9], prims: [P("sphere", [0, 0, 0], [2.0, 2.0, 2.0], "teal", { wedge: 90, rot: [0, 150, 0] })] },
    { id: "mantle", anchor: [-1.5, 0.9, 1.2], prims: [P("sphere", [0, 0, 0], [1.88, 1.88, 1.88], "danger", { wedge: 90, rot: [0, 150, 0] })] },
    { id: "outer", anchor: [1.0, -0.7, 1.1], prims: [P("sphere", [0, 0, 0], [1.15, 1.15, 1.15], "warning", { wedge: 90, glow: true, rot: [0, 150, 0] })] },
    { id: "inner", anchor: [0.1, -0.1, 0.9], prims: [P("sphere", [0, 0, 0], [0.55, 0.55, 0.55], "metal", { wedge: 90, rot: [0, 150, 0] })] },
  ],
};

/** A carbon atom: 6 protons and 6 neutrons in the nucleus, 2 electrons in the first shell and 4 in the second. */
const atom: ObjectDef = (() => {
  const nucleus: Array<[number, number, number]> = [
    [0.22, 0.1, 0.05],
    [-0.2, 0.15, 0.12],
    [0.05, -0.22, 0.14],
    [0.12, 0.2, -0.2],
    [-0.15, -0.1, -0.2],
    [0.2, -0.12, -0.12],
    [-0.05, 0.25, 0.02],
    [0.0, 0.0, 0.3],
    [-0.27, -0.02, -0.02],
    [0.3, -0.02, 0.0],
    [0.0, -0.3, -0.05],
    [0.02, 0.0, -0.32],
  ];
  const protons = nucleus.filter((_, i) => i % 2 === 0).map((p) => P("sphere", p, [0.17, 0.17, 0.17], "danger"));
  const neutrons = nucleus.filter((_, i) => i % 2 === 1).map((p) => P("sphere", p, [0.17, 0.17, 0.17], "neutral"));
  const shell1 = 1.1;
  const shell2 = 1.9;
  const electron = (r: number, deg: number) => P("sphere", [round(r * Math.cos(rad(deg))), round(r * Math.sin(rad(deg))), 0], [0.11, 0.11, 0.11], "accent", { glow: true });
  return {
    id: "atom",
    cut: NO_CUT,
    view: [-20, 38],
    base: [],
    parts: [
      { id: "protons", anchor: [0.2, 0.3, 0.3], prims: protons },
      { id: "neutrons", anchor: [-0.25, -0.25, 0.25], prims: neutrons },
      {
        id: "shells",
        anchor: [shell2 * 0.7, shell2 * 0.7, 0],
        prims: [P("torus", [0, 0, 0], [shell1, 0.025], "info", { opacity: 0.7 }), P("torus", [0, 0, 0], [shell2, 0.025], "info", { opacity: 0.7 })],
      },
      {
        id: "electrons",
        anchor: [-shell2 * 0.7, shell2 * 0.7, 0],
        prims: [electron(shell1, 40), electron(shell1, 220), electron(shell2, 10), electron(shell2, 100), electron(shell2, 190), electron(shell2, 280)],
      },
    ],
  };
})();

/** A water molecule: one oxygen, two hydrogens, bent at about 104.5 degrees. */
const water: ObjectDef = (() => {
  const half = 52.25; // half of 104.5 degrees
  const bond = 1.25;
  const h = (side: 1 | -1): V3 => [round(side * bond * Math.sin(rad(half))), round(-bond * Math.cos(rad(half)) + 0.15), 0];
  const bondPrim = (side: 1 | -1): Prim => {
    const [hx, hy] = h(side);
    const len = Math.hypot(hx, hy - 0.15);
    // a cylinder lies along y by default: tilt it to point from the oxygen to the hydrogen
    const angle = (Math.atan2(hx, hy - 0.15) * 180) / Math.PI;
    return P("cylinder", [round(hx / 2), round((hy + 0.15) / 2), 0], [0.07, round(len)], "metal", { rot: [0, 0, round(-angle + 180)] });
  };
  return {
    id: "water",
    cut: NO_CUT,
    view: [-15, 10],
    base: [],
    parts: [
      { id: "oxygen", anchor: [0, 0.95, 0], prims: [P("sphere", [0, 0.15, 0], [0.62, 0.62, 0.62], "danger")] },
      { id: "hydrogen", anchor: [0, -1.4, 0], prims: [P("sphere", h(1), [0.36, 0.36, 0.36], "glass"), P("sphere", h(-1), [0.36, 0.36, 0.36], "glass")] },
      { id: "bonds", anchor: [1.3, 0.35, 0.3], prims: [bondPrim(1), bondPrim(-1)] },
    ],
  };
})();

/** A flower: stem, leaf, sepals, petals, stamens and the carpel (stigma, style, ovary). */
const flower: ObjectDef = (() => {
  const ring = (n: number, r: number, y: number, size: number[], tone: Tone, tilt: number, extra: Partial<Prim> = {}): Prim[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (360 / n) * i;
      return P("sphere", [round(r * Math.cos(rad(a))), y, round(r * Math.sin(rad(a)))], size, tone, { rot: [0, round(-a), tilt], ...extra });
    });
  const stamens = Array.from({ length: 5 }, (_, i) => {
    const a = (360 / 5) * i + 20;
    const x = 0.5 * Math.cos(rad(a));
    const z = 0.5 * Math.sin(rad(a));
    return [P("cylinder", [round(x), 2.35, round(z)], [0.025, 0.8], "neutral"), P("sphere", [round(x), 2.8, round(z)], [0.1, 0.07, 0.1], "warning")];
  }).flat();
  const parts: ObjectPart[] = [
    { id: "stem", anchor: [0.2, 0.7, 0], prims: [P("cylinder", [0, 0.9, 0], [0.09, 2.0], "teal")] },
    { id: "leaf", anchor: [-1.25, 0.95, 0], prims: [P("sphere", [-0.7, 0.85, 0], [0.65, 0.07, 0.28], "teal", { rot: [0, 0, 22] })] },
    { id: "sepals", anchor: [0.6, 1.7, 0.2], prims: ring(5, 0.28, 1.95, [0.3, 0.05, 0.1], "teal", -20) },
    { id: "petals", anchor: [1.35, 2.7, 0.3], prims: ring(5, 0.85, 2.45, [0.62, 0.05, 0.3], "danger", 24) },
    { id: "stamens", anchor: [-0.9, 3.05, 0.4], prims: stamens },
    {
      id: "carpel",
      anchor: [0.35, 3.0, -0.1],
      prims: [P("sphere", [0, 2.12, 0], [0.22, 0.26, 0.22], "teal"), P("cylinder", [0, 2.55, 0], [0.04, 0.7], "teal"), P("sphere", [0, 2.92, 0], [0.09, 0.09, 0.09], "accent")],
    },
  ];
  return { id: "flower", cut: NO_CUT, view: [-20, 12], base: [], parts };
})();

/** The Earth, the Moon and the Sun. Not to scale, and the tilt is the real 23.5 degrees. */
const solar: ObjectDef = {
  id: "solar",
  cut: NO_CUT,
  view: [-10, 50],
  base: [],
  parts: [
    { id: "sun", anchor: [-2.6, 1.5, 0], prims: [P("sphere", [-2.6, 0, 0], [1.0, 1.0, 1.0], "warning", { glow: true })] },
    { id: "orbit", anchor: [-1.0, 0, 3.3], prims: [P("torus", [-2.6, 0, 0], [3.4, 0.02], "neutral", { rot: [90, 0, 0], opacity: 0.8 })] },
    { id: "earth", anchor: [0.8, 0.95, 0.2], prims: [P("sphere", [0.8, 0, 0], [0.62, 0.62, 0.62], "info")] },
    { id: "axis", anchor: [0.8, 1.15, 0], prims: [P("cylinder", [0.8, 0, 0], [0.03, 2.0], "metal", { rot: [0, 0, 23.5] })] },
    {
      id: "moon",
      anchor: [2.2, 0.55, 0],
      prims: [P("sphere", [2.05, 0.15, 0.55], [0.17, 0.17, 0.17], "neutral"), P("torus", [0.8, 0, 0], [1.25, 0.014], "neutral", { rot: [90, 0, 0], opacity: 0.6 })],
    },
  ],
};

/** A lever: the fulcrum sits between the load and the effort. */
const lever: ObjectDef = {
  id: "lever",
  cut: NO_CUT,
  view: [-15, 14],
  base: [P("box", [0, -0.75, 0], [7.4, 0.15, 2.2], "neutral")],
  parts: [
    { id: "beam", anchor: [0.4, 0.95, 0], prims: [P("box", [0, 0.25, 0], [6.4, 0.22, 0.7], "warning", { rot: [0, 0, -7] })] },
    { id: "fulcrum", anchor: [0, -0.9, 0.6], prims: [P("cone", [0, -0.35, 0], [0.55, 0.8], "metal")] },
    { id: "load", anchor: [-2.7, 1.75, 0], prims: [P("box", [-2.7, 1.05, 0], [0.95, 0.95, 0.95], "neutral")] },
    {
      id: "effort",
      anchor: [2.65, 1.3, 0],
      prims: [P("cylinder", [2.7, 1.2, 0], [0.07, 0.8], "danger"), P("cone", [2.7, 0.7, 0], [0.18, 0.35], "danger", { rot: [0, 0, 180] })],
    },
  ],
};

/** DNA: a double helix of 20 steps, made by a loop. Two backbones and the base pairs between them. */
const dna: ObjectDef = (() => {
  const steps = 20;
  const radius = 0.95;
  const rise = 0.3;
  const twist = 36;
  const y0 = -((steps - 1) * rise) / 2;
  const angle = (i: number) => i * twist;
  const strand = (offset: number) =>
    Array.from({ length: steps }, (_, i): Prim => {
      const a = angle(i) + offset;
      return P("sphere", [round(radius * Math.cos(rad(a))), round(y0 + i * rise), round(radius * Math.sin(rad(a)))], [0.13, 0.13, 0.13], offset === 0 ? "accent" : "danger");
    });
  const rungs = Array.from({ length: steps }, (_, i): Prim => {
    const a = angle(i);
    const half = radius * 0.5;
    // a rung is two coloured halves meeting in the middle: the paired bases
    return P("box", [0, round(y0 + i * rise), 0], [round(radius * 2), 0.07, 0.07], i % 2 === 0 ? "warning" : "teal", { rot: [0, round(-a), 0], opacity: half > 0 ? 1 : 1 });
  });
  return {
    id: "dna",
    cut: NO_CUT,
    view: [-30, 8],
    base: [],
    parts: [
      { id: "strand1", anchor: [1.1, 1.2, 0.2], prims: strand(0) },
      { id: "strand2", anchor: [-1.1, -0.3, 0.2], prims: strand(180) },
      { id: "pairs", anchor: [0, -2.2, 0.9], prims: rungs },
    ],
  };
})();

export const MORE_OBJECTS: Record<string, ObjectDef> = { earth, atom, water, flower, solar, lever, dna };

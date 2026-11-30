import type { Say } from "../types";
import type { ShapeSpec } from "./shape/types";

/**
 * The Scene Spec: one small, closed description that every drawn explanation uses, whatever the topic.
 * The author (a person now, a model later) fills the slots with words and relations. Code does the geometry, layout,
 * timing and style. No coordinates, no drawing code and no free-form markup ever come from the author.
 *
 * Concept types decide the picture, not the subject. A new topic needs no new code when its concept type exists.
 */
export type ConceptType =
  | "quantity" // formulas and graphs: parametric figures with sliders (the physics figures)
  | "structure" // parts of a thing
  | "process" // stages in order, or a cycle
  | "cause_effect"
  | "comparison"
  | "timeline"
  | "hierarchy"
  | "spatial"
  | "worked"
  | "scale"
  | "text"
  | "procedure";

/** Concept types that have a renderer today. The others are reserved so scenes can be planned for them later. */
export const DRAWN_CONCEPTS = ["structure", "process", "comparison", "timeline", "object3d"] as const;
export type DrawnConcept = (typeof DRAWN_CONCEPTS)[number];

/**
 * How far a claim in a scene has been checked.
 *  computed   code worked it out or checked it (solvers, units, balanced equations)
 *  reviewed   a subject reviewer approved it
 *  unreviewed written by our team, no reviewer yet
 *  model      written by a model, nothing checked it
 * A scene is only as trusted as its weakest claim.
 */
export type Provenance = "computed" | "reviewed" | "unreviewed" | "model";

export interface Beat {
  /** The sentence Brownie says while the nodes below appear. */
  say: Say;
  /** Node ids revealed by this beat, in the order they draw. */
  reveals: string[];
}

export interface Part {
  id: string;
  /** Short, for the drawing (a few words). */
  label: Say;
  /** One or two sentences, said when the learner taps the part. */
  meaning: Say;
}

interface SceneBase {
  id: string;
  subject: string;
  topic: string;
  title: Say;
  beats: Beat[];
  provenance: Provenance;
}

export interface StructureScene extends SceneBase {
  concept: "structure";
  container: Say;
  parts: Part[];
}

export interface ProcessScene extends SceneBase {
  concept: "process";
  /** True when the last stage leads back to the first. */
  loop: boolean;
  stages: Part[];
}

export interface ComparisonRow {
  id: string;
  aspect: Say;
  left: Say;
  right: Say;
  meaning: Say;
}

export interface ComparisonScene extends SceneBase {
  concept: "comparison";
  left: Say;
  right: Say;
  rows: ComparisonRow[];
}

export interface TimelineScene extends SceneBase {
  concept: "timeline";
  events: Array<Part & { when: Say }>;
}

/**
 * A 3D object from the part library (see objects.ts). The parts here name and explain parts of that object; the geometry is the
 * library's. A model may write the `shape` (data only, fully checked); it never picks geometry any other way.
 */
export interface Object3DScene extends SceneBase {
  concept: "object3d";
  objectId: string;
  /** When set, the geometry is this shape (the data-only object description in ./shape) instead of a library object; `objectId` is then just a label. */
  shape?: ShapeSpec;
  parts: Part[];
}

export type Scene = StructureScene | ProcessScene | ComparisonScene | TimelineScene | Object3DScene;

/** What the model-free parts of the system say about a scene's trustworthiness, in the learner's words (copy keys). */
export const PROVENANCE_NOTE: Record<Provenance, string> = {
  computed: "ui.scene.trust.computed",
  reviewed: "ui.scene.trust.reviewed",
  unreviewed: "ui.scene.trust.unreviewed",
  model: "ui.scene.trust.model",
};

const ORDER: Provenance[] = ["model", "unreviewed", "reviewed", "computed"];

/** The weakest of the given levels (a scene is only as trusted as its weakest claim). */
export function weakest(levels: Provenance[]): Provenance {
  if (!levels.length) return "model";
  return levels.reduce((a, b) => (ORDER.indexOf(b) < ORDER.indexOf(a) ? b : a));
}

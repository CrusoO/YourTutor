import { copy } from "../copy";
import { objectById } from "./objects";
import { proceduralById } from "./objects-procedural";
import { validateShape, declaredParts } from "./shape/validate";
import type { Scene } from "./types";

/**
 * The checker every scene passes before it is drawn, whoever wrote it (a person now, a model later).
 * It enforces the closed vocabulary and the limits that keep drawings readable on a phone. It never fixes anything:
 * a scene that fails is not shown.
 */
export const LIMITS = {
  title: 40,
  label: 26,
  meaning: 240,
  beat: 420,
  cell: 34,
  structureParts: [2, 9],
  processStages: [2, 6],
  comparisonRows: [1, 5],
  timelineEvents: [2, 6],
  beats: [1, 12],
  actionsPerBeat: 3,
} as const;

export interface SceneCheck {
  ok: boolean;
  errors: string[];
}

function nodeIds(s: Scene): string[] {
  switch (s.concept) {
    case "structure":
      return ["container", ...s.parts.map((p) => p.id)];
    case "process":
      return s.stages.map((p) => p.id);
    case "comparison":
      return ["head", ...s.rows.map((r) => r.id)];
    case "timeline":
      return s.events.map((e) => e.id);
    case "object3d":
      return s.parts.map((p) => p.id);
  }
}

export function validateScene(s: Scene): SceneCheck {
  const errors: string[] = [];
  const text = (say: { key: string }) => copy(say as { key: string });
  const need = (cond: boolean, msg: string) => {
    if (!cond) errors.push(`${s.id}: ${msg}`);
  };
  const within = (n: number, [lo, hi]: readonly [number, number], what: string) => need(n >= lo && n <= hi, `${what} must be ${lo} to ${hi}, got ${n}`);
  const short = (say: { key: string }, max: number, what: string) => {
    const t = text(say);
    need(t !== say.key && t.trim().length > 0, `${what} has no text (${say.key})`);
    need(t.length <= max, `${what} is ${t.length} characters, over ${max}: "${t}"`);
  };

  need(/^[a-z0-9-]+$/.test(s.id), "id must be lower-case letters, digits and hyphens");
  short(s.title, LIMITS.title, "title");

  const ids = nodeIds(s);
  need(new Set(ids).size === ids.length, "node ids must be unique");

  switch (s.concept) {
    case "structure":
      within(s.parts.length, LIMITS.structureParts, "parts");
      short(s.container, LIMITS.label, "container");
      for (const p of s.parts) {
        short(p.label, LIMITS.label, `label of ${p.id}`);
        short(p.meaning, LIMITS.meaning, `meaning of ${p.id}`);
      }
      break;
    case "process":
      within(s.stages.length, LIMITS.processStages, "stages");
      need(!s.loop || s.stages.length >= 3, "a cycle needs at least 3 stages");
      for (const p of s.stages) {
        short(p.label, LIMITS.label, `label of ${p.id}`);
        short(p.meaning, LIMITS.meaning, `meaning of ${p.id}`);
      }
      break;
    case "comparison":
      within(s.rows.length, LIMITS.comparisonRows, "rows");
      short(s.left, LIMITS.label, "left heading");
      short(s.right, LIMITS.label, "right heading");
      for (const r of s.rows) {
        short(r.aspect, LIMITS.label, `aspect of ${r.id}`);
        short(r.left, LIMITS.cell, `left cell of ${r.id}`);
        short(r.right, LIMITS.cell, `right cell of ${r.id}`);
        short(r.meaning, LIMITS.meaning, `meaning of ${r.id}`);
      }
      break;
    case "object3d": {
      // a scene carries either a library object (by id) or its own shape, which must pass the shape checks
      const shape = s.shape ? validateShape(s.shape) : null;
      const proc = s.shape ? undefined : proceduralById(s.objectId);
      const def = s.shape || proc ? undefined : objectById(s.objectId);
      if (shape) for (const e of shape.errors) errors.push(`shape: ${e}`);
      else need(!!def || !!proc, `unknown 3D object "${s.objectId}"`);
      const shapeParts = shape?.spec ? declaredParts(shape.spec) : null;
      within(s.parts.length, LIMITS.structureParts, "parts");
      for (const p of s.parts) {
        if (shape) need(!shapeParts || shapeParts.includes(p.id), `part "${p.id}" is not part of the shape`);
        else need((!def && !proc) || !!def?.parts.some((dp) => dp.id === p.id) || !!proc?.parts.includes(p.id), `part "${p.id}" is not part of the 3D object "${s.objectId}"`);
        short(p.label, LIMITS.label, `label of ${p.id}`);
        short(p.meaning, LIMITS.meaning, `meaning of ${p.id}`);
      }
      break;
    }
    case "timeline":
      within(s.events.length, LIMITS.timelineEvents, "events");
      for (const e of s.events) {
        short(e.when, 14, `date of ${e.id}`);
        short(e.label, LIMITS.label, `label of ${e.id}`);
        short(e.meaning, LIMITS.meaning, `meaning of ${e.id}`);
      }
      break;
  }

  within(s.beats.length, LIMITS.beats, "beats");
  const seen: string[] = [];
  for (const [i, b] of s.beats.entries()) {
    short(b.say, LIMITS.beat, `beat ${i + 1}`);
    const acts = b.acts ?? [];
    need(b.reveals.length > 0 || acts.length > 0, `beat ${i + 1} reveals nothing`);
    if (acts.length) {
      need(s.concept === "object3d", `beat ${i + 1}: only a 3D object can have actions`);
      within(acts.length, [1, LIMITS.actionsPerBeat], `actions of beat ${i + 1}`);
      for (const a of acts) {
        const known = (id: string | undefined) => !!id && ids.includes(id);
        if (a.kind === "flow") {
          need(!!a.via && a.via.length >= 2 && a.via.length <= 4 && a.via.every((v) => known(v)), `beat ${i + 1}: a flow needs 2 to 4 known parts in "via"`);
        } else if (a.kind === "pulse" || a.kind === "glow" || a.kind === "focus") {
          need(known(a.part), `beat ${i + 1}: ${a.kind} needs a known part`);
        } else if (a.part !== undefined) {
          need(known(a.part), `beat ${i + 1}: ${a.kind} names an unknown part "${a.part}"`);
        }
      }
    }
    for (const id of b.reveals) {
      need(ids.includes(id), `beat ${i + 1} reveals unknown node "${id}"`);
      need(!seen.includes(id), `node "${id}" is revealed twice`);
      seen.push(id);
    }
  }
  for (const id of ids) need(seen.includes(id), `node "${id}" is never revealed`);

  return { ok: errors.length === 0, errors };
}

import type { Say } from "../types";
import { dynamicText, forgetDynamicScene, newDynamicId, rememberDynamicScene } from "./author";
import { ACTION_AMOUNTS, ACTION_DIRS, ACTION_KINDS, ACTION_REPEATS, ACTION_SPEEDS, ACTION_TONES, type Action, type Beat, type Provenance, type Scene } from "./types";
import { objectById } from "./objects";
import { proceduralById } from "./objects-procedural";
import { validateShape } from "./shape/validate";
import { validateScene } from "./validate";

/**
 * A scene a model drew arrives from the server as plain data. The server already checked every field; this checks it again on
 * the device with the scene checker (never trust one side alone), gives the words their copy keys, and keeps the scene in
 * memory for this visit. Anything that does not pass is dropped: it is never drawn.
 */
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

export function sceneFromWire(wire: unknown): Scene | null {
  if (!isObj(wire)) return null;
  const id = newDynamicId();
  const t = dynamicText(id);
  const say = (v: unknown): Say | null => {
    const s = str(v);
    return s === null ? null : t(s);
  };
  try {
    const built = build(wire, id, say);
    if (!built) throw new Error("shape");
    // The words are registered before the check so the checker can read them; a failure forgets them again.
    if (!validateScene(built).ok) throw new Error("limits");
    rememberDynamicScene(built);
    return built;
  } catch {
    forgetDynamicScene(id);
    return null;
  }
}

const oneOf = <T extends string>(list: readonly T[], v: unknown): T | undefined | null => (v === undefined ? undefined : typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : null);

/** The actions of one beat, from plain data. Anything not in the closed lists makes the whole scene refused (null). */
function actsOf(raw: unknown): Action[] | null {
  if (!Array.isArray(raw)) return null;
  const out: Action[] = [];
  for (const a of raw) {
    if (!isObj(a)) return null;
    const kind = oneOf(ACTION_KINDS, a.kind);
    const speed = oneOf(ACTION_SPEEDS, a.speed);
    const amount = oneOf(ACTION_AMOUNTS, a.amount);
    const dir = oneOf(ACTION_DIRS, a.dir);
    const tone = oneOf(ACTION_TONES, a.tone);
    const repeat = oneOf(ACTION_REPEATS, a.repeat);
    if (!kind || speed === null || amount === null || dir === null || tone === null || repeat === null) return null;
    if (a.part !== undefined && typeof a.part !== "string") return null;
    if (a.via !== undefined && !(Array.isArray(a.via) && a.via.every((v) => typeof v === "string"))) return null;
    const act: Action = { kind };
    if (a.part !== undefined) act.part = a.part as string;
    if (a.via !== undefined) act.via = a.via as string[];
    if (speed) act.speed = speed;
    if (amount) act.amount = amount;
    if (dir) act.dir = dir;
    if (tone) act.tone = tone;
    if (repeat) act.repeat = repeat;
    out.push(act);
  }
  return out;
}

function beatsOf(raw: unknown, say: (v: unknown) => Say | null): Beat[] | null {
  if (!Array.isArray(raw)) return null;
  const out: Beat[] = [];
  for (const b of raw) {
    if (!isObj(b) || !Array.isArray(b.reveals) || !b.reveals.every((x) => typeof x === "string")) return null;
    const s = say(b.say);
    if (!s) return null;
    const acts = b.acts === undefined ? undefined : actsOf(b.acts);
    if (acts === null) return null;
    out.push(acts ? { say: s, reveals: b.reveals as string[], acts } : { say: s, reveals: b.reveals as string[] });
  }
  return out;
}

function partsOf<T extends { when?: Say }>(raw: unknown, say: (v: unknown) => Say | null, withWhen: boolean): Array<{ id: string; label: Say; meaning: Say } & T> | null {
  if (!Array.isArray(raw)) return null;
  const out: Array<{ id: string; label: Say; meaning: Say } & T> = [];
  for (const p of raw) {
    if (!isObj(p)) return null;
    const idv = str(p.id);
    const label = say(p.label);
    const meaning = say(p.meaning);
    if (!idv || !label || !meaning) return null;
    const part = { id: idv, label, meaning } as { id: string; label: Say; meaning: Say } & T;
    if (withWhen) {
      const when = say(p.when);
      if (!when) return null;
      part.when = when;
    }
    out.push(part);
  }
  return out;
}

function build(w: Obj, id: string, say: (v: unknown) => Say | null): Scene | null {
  const title = say(w.title);
  const beats = beatsOf(w.beats, say);
  if (!title || !beats) return null;
  const base = { id, subject: "model", topic: id, title, beats, provenance: "model" as Provenance };
  switch (w.concept) {
    case "process": {
      const stages = partsOf(w.stages, say, false);
      return stages ? { ...base, concept: "process", loop: w.loop === true, stages } : null;
    }
    case "structure": {
      const parts = partsOf(w.parts, say, false);
      const container = say(w.container);
      return parts && container ? { ...base, concept: "structure", container, parts } : null;
    }
    case "timeline": {
      const events = partsOf<{ when: Say }>(w.events, say, true);
      return events ? { ...base, concept: "timeline", events } : null;
    }
    case "comparison": {
      const left = say(w.left);
      const right = say(w.right);
      if (!left || !right || !Array.isArray(w.rows)) return null;
      const rows = [];
      for (const r of w.rows) {
        if (!isObj(r)) return null;
        const rid = str(r.id);
        const aspect = say(r.aspect);
        const l = say(r.left);
        const rr = say(r.right);
        const meaning = say(r.meaning);
        if (!rid || !aspect || !l || !rr || !meaning) return null;
        rows.push({ id: rid, aspect, left: l, right: rr, meaning });
      }
      return { ...base, concept: "comparison", left, right, rows };
    }
    case "object3d": {
      // an object picked by name from our own library (the part library or a built-by-maths object): the id must be one we have
      if (typeof w.object === "string" && w.shape === undefined) {
        const parts = partsOf(w.parts, say, false);
        const known = !!proceduralById(w.object) || !!objectById(w.object);
        return known && parts ? { ...base, concept: "object3d", objectId: w.object, parts } : null;
      }
      // a model-written 3D object: the shape is data only and is checked in full (the same checks as the server's), never trusted as sent
      const shape = validateShape(w.shape);
      const parts = partsOf(w.parts, say, false);
      return shape.ok && shape.spec && parts ? { ...base, concept: "object3d", objectId: "shape:model", shape: shape.spec, parts } : null;
    }
    default:
      return null;
  }
}

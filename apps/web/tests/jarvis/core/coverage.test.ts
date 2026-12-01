import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { SCENES } from "@/lib/jarvis/scene/library";
import { OBJECTS } from "@/lib/jarvis/scene/objects";
import { PROCEDURAL } from "@/lib/jarvis/scene/objects-procedural";
import type { Object3DScene } from "@/lib/jarvis/scene/types";
import { TOPICS } from "@/lib/jarvis/ui/curriculum";

/**
 * The coverage list is the one place that says which topic may open which drawing. These tests are the release gates:
 *  - a topic opens ONLY the object the list maps it to (no stand-in, no nearest drawing);
 *  - nothing is called "checked" without facts measured on its mesh, or "reviewed" without a named reviewer's signature;
 *  - a drawing that is not reviewed says so on screen (provenance "unreviewed").
 */
type Row = { topicId: string; topic: string | null; class: string; subject: string; chapterRef: string; objectIds: string[]; status: string; reviewer: string | null; date: string | null };
const dir = "../../packages/shared/fixtures/scene_objects/";
const COVERAGE = JSON.parse(readFileSync(resolve(process.cwd(), dir + "coverage.json"), "utf-8")) as { statuses: string[]; rows: Row[] };
const FACTS = JSON.parse(readFileSync(resolve(process.cwd(), dir + "structure.json"), "utf-8")) as Record<string, { reviewed: boolean }>;
const LADDER = COVERAGE.statuses;
const rank = (s: string) => LADDER.indexOf(s);

const objectExists = (id: string) => Boolean(OBJECTS[id] ?? PROCEDURAL.find((p) => p.id === id));
const threeScenes = SCENES.filter((s): s is Object3DScene => s.concept === "object3d");

describe("the coverage list", () => {
  it("has unique topics, a known status on every row, and objects only where something is built", () => {
    const seen = new Set<string>();
    for (const r of COVERAGE.rows) {
      expect(seen.has(r.topicId), `duplicate ${r.topicId}`).toBe(false);
      seen.add(r.topicId);
      expect(rank(r.status), `${r.topicId}: unknown status ${r.status}`).toBeGreaterThanOrEqual(0);
      if (rank(r.status) >= rank("building")) expect(r.objectIds.length, `${r.topicId} is ${r.status} but names no object`).toBeGreaterThan(0);
      else expect(r.objectIds, `${r.topicId} is ${r.status} but names an object`).toEqual([]);
      for (const o of r.objectIds) expect(objectExists(o), `${r.topicId}: object ${o} does not exist`).toBe(true);
    }
  });

  it("calls an object checked only when its structure facts exist, and reviewed only when a named reviewer signed them", () => {
    for (const r of COVERAGE.rows) {
      if (rank(r.status) >= rank("checked")) for (const o of r.objectIds) expect(FACTS[o], `${r.topicId}: ${o} has no structure facts`).toBeDefined();
      if (rank(r.status) >= rank("reviewed")) {
        expect(r.reviewer, `${r.topicId} is ${r.status} with no reviewer`).toBeTruthy();
        expect(r.date, `${r.topicId} has no review date`).toBeTruthy();
        for (const o of r.objectIds) expect(FACTS[o].reviewed, `${r.topicId}: ${o} facts are not signed`).toBe(true);
      }
    }
    // and the other way round: signed facts need a reviewed row, so a signature cannot sit unused or be claimed twice
    for (const [id, f] of Object.entries(FACTS).filter(([k]) => !k.startsWith("_"))) {
      if (f.reviewed) expect(COVERAGE.rows.some((r) => r.objectIds.includes(id) && rank(r.status) >= rank("reviewed")), `${id} is signed but no topic is reviewed`).toBe(true);
    }
  });

  it("covers every object we have: each built-by-maths object is at least checked, each library lesson is mapped", () => {
    for (const p of PROCEDURAL) {
      const rows = COVERAGE.rows.filter((r) => r.objectIds.includes(p.id));
      expect(rows.length, `${p.id} is in no coverage row`).toBeGreaterThan(0);
      for (const r of rows) expect(rank(r.status), `${p.id} (${r.topicId}) is built by maths but below checked`).toBeGreaterThanOrEqual(rank("checked"));
    }
    for (const o of Object.keys(OBJECTS)) expect(COVERAGE.rows.some((r) => r.objectIds.includes(o)), `library object ${o} is in no coverage row`).toBe(true);
  });
});

describe("no stand-ins: a topic opens only the drawing the list maps it to", () => {
  it("every library 3D lesson is mapped by exactly its own topic, with its own object", () => {
    for (const s of threeScenes) {
      const rows = COVERAGE.rows.filter((r) => r.topic === s.topic);
      expect(rows.length, `lesson ${s.topic} has no coverage row`).toBe(1);
      expect(rows[0].objectIds, `lesson ${s.topic} opens ${s.objectId}, which its row does not map`).toContain(s.objectId);
    }
  });

  it("every curriculum topic that plays a drawing is in the list, and the list never points a topic at a scene it does not play", () => {
    for (const t of TOPICS.filter((x) => x.scene)) {
      const scene = SCENES.find((s) => s.id === t.scene);
      expect(scene, `topic ${t.id} plays a scene that does not exist`).toBeDefined();
      if (scene?.concept !== "object3d") continue; // a flat explainer (process, comparison, timeline) is not an object
      expect(COVERAGE.rows.some((r) => r.topic === t.id), `topic ${t.id} is not in the coverage list`).toBe(true);
    }
    for (const r of COVERAGE.rows.filter((x) => x.topic)) {
      const t = TOPICS.find((x) => x.id === r.topic);
      expect(t, `${r.topicId} names the topic ${r.topic}, which does not exist`).toBeDefined();
      expect(t!.scene, `${r.topicId}: topic ${r.topic} plays no drawing`).toBe(r.topic);
    }
  });

  it("a drawing that is not reviewed says so on screen", () => {
    for (const s of threeScenes) {
      const row = COVERAGE.rows.find((r) => r.topic === s.topic)!;
      if (rank(row.status) < rank("reviewed")) expect(s.provenance, s.id).toBe("unreviewed");
    }
  });
});

describe("the words a question is matched on, on the device", () => {
  const undrawn = COVERAGE.rows.filter((r) => rank(r.status) < rank("building")) as Array<Row & { name?: string; words?: string[] }>;

  it("every undrawn topic has a plain name and plain lower-case match words", () => {
    for (const r of undrawn) {
      expect(r.name?.length, `${r.topicId} has no name`).toBeGreaterThan(2);
      expect(r.words?.length, `${r.topicId} has no match words`).toBeGreaterThan(0);
      for (const w of r.words ?? []) expect(w, `${r.topicId}: "${w}"`).toMatch(/^[a-z0-9' ]+$/);
    }
  });

  it("no match word belongs to two topics, so the answer cannot depend on which came first", () => {
    const owner = new Map<string, string>();
    for (const r of undrawn)
      for (const w of r.words ?? []) {
        expect(owner.has(w) ? owner.get(w) : r.topicId, `"${w}" is in two topics`).toBe(r.topicId);
        owner.set(w, r.topicId);
      }
  });

  it("a topic that gets a drawing stops being a gap: drawn rows carry no match words", () => {
    for (const r of COVERAGE.rows.filter((x) => rank(x.status) >= rank("building"))) expect((r as { words?: string[] }).words, r.topicId).toBeUndefined();
  });
});

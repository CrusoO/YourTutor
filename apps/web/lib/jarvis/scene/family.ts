import { copy } from "../copy";
import type { Diagnosis, Family, Lesson, ParsedProblem, Say } from "../types";
import { sceneById } from "./library";
import { PROVENANCE_NOTE, type Scene } from "./types";

/**
 * The "scene" family plays an authored scene as a lesson: the same session, voice, captions, tap-to-ask and figure machinery
 * as a problem, with no numbers to solve. Beats become reveal beats; each beat turns on its own cue so the nodes draw in as
 * Brownie says the sentence.
 */
const say = (key: string, params?: Record<string, string | number>): Say => (params ? { key, params } : { key });

/** The "problem" that starts a scene lesson: it only names the scene. */
export function sceneProblem(sceneId: string): ParsedProblem {
  return { family: "scene", topic: sceneId, givens: [], missing: [], notes: [], confidence: 1, extra: { sceneId } };
}

function sceneOf(p: ParsedProblem): Scene {
  const s = sceneById(String(p.extra?.sceneId ?? p.topic));
  if (!s) throw new Error(`unknown scene ${p.topic}`);
  return s;
}

/** About how long a sentence takes to read, so the picture does not race ahead of a reader. Voice, when on, can only lengthen it. */
export function holdFor(text: string): number {
  return Math.max(2600, Math.min(14000, Math.round(text.length * 62)));
}

export function buildSceneLesson(p: ParsedProblem): Lesson {
  const s = sceneOf(p);
  return {
    id: `scene-${s.id}`,
    family: "scene",
    title: s.title,
    problem: p,
    solution: {
      answers: [],
      steps: s.beats.map((b) => ({ say: b.say })),
      checks: [],
      verified: false,
      note: say(PROVENANCE_NOTE[s.provenance]),
    },
    figure: { id: "scene", params: {}, data: { sceneId: s.id } },
    steps: [
      {
        kind: "reveal",
        id: "reveal",
        beats: s.beats.map((b, i) => ({ say: b.say, cues: [`b${i}`], chips: [], holdMs: holdFor(copy(b.say)) })),
      },
      { kind: "recap", id: "recap", say: say("ui.scene.recap", { title: copy(s.title) }), chips: [] },
    ],
    skills: [],
  };
}

export const sceneFamily: Family = {
  id: "scene",
  // Scenes are never read from typed text: the conversation starts them from a topic choice.
  match: () => null,
  complete: (p) => p,
  readBack: (p) => say("ui.scene.read", { title: copy(sceneOf(p).title) }),
  lesson: buildSceneLesson,
  diagnose: (): Diagnosis => ({ correct: true, skill: "JV.SCENE.VIEW" }),
};

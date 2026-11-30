import { fromBody, type DrawFn, type DrawResult } from "./draw";

/** A wire scene like the server returns, for tests. */
export const SAMPLE_WIRE = {
  kind: "scene",
  scene: {
    concept: "process",
    title: "How rain forms",
    loop: true,
    provenance: "model",
    stages: [
      { id: "s1", label: "Evaporation", meaning: "The sun warms water and it rises as vapour." },
      { id: "s2", label: "Condensation", meaning: "The vapour cools and forms clouds." },
      { id: "s3", label: "Rain", meaning: "Drops get heavy and fall." },
    ],
    beats: [
      { say: "Water rises.", reveals: ["s1"] },
      { say: "Clouds form.", reveals: ["s2"] },
      { say: "Rain falls.", reveals: ["s3"] },
    ],
  },
};

/** A deterministic DrawFn for tests: answers with the given server body (or a good scene) and records the questions. Never touches the network. */
export function fakeDraw(body: unknown = SAMPLE_WIRE): DrawFn & { calls: string[] } {
  const fn = (async (question: string): Promise<DrawResult> => {
    fn.calls.push(question);
    return fromBody(body);
  }) as DrawFn & { calls: string[] };
  fn.calls = [];
  return fn;
}

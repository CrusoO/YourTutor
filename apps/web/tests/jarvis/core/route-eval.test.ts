import { describe, expect, it } from "vitest";
import { findGap } from "@/lib/jarvis/scene/coverage";
import { FAMILIES } from "@/lib/jarvis/families";
import { routeText } from "@/lib/jarvis/router";
import { startRoute } from "@/lib/jarvis/ui/start-route";

/**
 * Route eval: questions a student might really type, and where each must end up. It runs the same real functions in the order the screen
 * uses them at the start (a short topic or subject phrase, then problem solving, then an honest "not drawn yet"), so a change that sends a
 * question to the wrong lesson fails here. The model is never involved.
 */
function whereTo(text: string): string {
  const start = startRoute(text);
  if (start.k === "gap") return `gap:${start.gap.topicId}`;
  if (start.k === "topic") return `topic:${start.id}`;
  if (start.k === "subject") return `subject:${start.id}`;
  const r = routeText(text, { screen: () => "ok", families: FAMILIES });
  if (r.kind === "solve") return "solve";
  if (r.kind === "greeting") return "greeting";
  if (r.kind === "ambiguous") return "ambiguous";
  const gap = findGap(text);
  if (gap) return `gap:${gap.topicId}`;
  return r.kind === "concept" ? "concept" : "unsure";
}

const CASES: Array<[string, string]> = [
  // pictures we have
  ["show me the heart", "topic:heart3d"],
  ["how does the heart pump blood", "topic:heart3d"],
  ["what are the lungs for", "topic:lungs3d"],
  ["explain the human eye", "topic:eye3d"],
  ["i want to learn about neurons", "topic:neuron3d"],
  ["what does the kidney do", "topic:kidney3d"],
  ["what is glucose", "topic:glucose3d"],
  ["show me an atom", "topic:atom3d"],
  ["protons and neutrons", "topic:atom3d"],
  ["methane", "topic:methane3d"],
  ["ammonia molecule", "topic:ammonia3d"],
  ["carbon dioxide", "topic:carbondioxide3d"],
  ["what is a cube", "topic:cube3d"],
  ["show me a cone", "topic:cone3d"],
  ["a sphere", "topic:sphere3d"],
  ["cylinder", "topic:cylinder3d"],
  ["a square pyramid", "topic:pyramid3d"],
  ["triangular prism", "topic:prism3d"],
  ["cuboid", "topic:cuboid3d"],
  ["how does photosynthesis work", "topic:photosynthesis"],
  ["how do plants make food", "topic:photosynthesis"],
  ["the plant cell", "topic:plantcell3d"],
  ["what is dna", "topic:dna3d"],
  ["how does a lever work", "topic:lever3d"],
  ["how does a jet engine work", "topic:jetengine3d"],
  ["layers of the earth", "topic:earth3d"],
  ["why do we have seasons", "topic:solar3d"],
  ["what is the water cycle", "topic:watercycle"],
  ["acids and bases", "topic:acids"],
  // subjects
  ["maths", "subject:maths"],
  ["i want to learn physics", "subject:physics"],
  ["chemistry", "subject:chemistry"],
  ["biology", "subject:biology"],
  // problems the solver can read
  ["a candle 30 cm in front of a concave mirror with focal length 10 cm", "solve"],
  ["Solve 2x + 5 = 17", "solve"],
  ["a 12 V battery across a 4 ohm resistor, find the current", "solve"],
  ["a car travels 120 km in 2 hours, find its speed", "solve"],
  ["a 5 kg mass accelerates at 2 m/s2, find the force", "solve"],
  ["an object 20 cm from a convex lens of focal length 10 cm", "solve"],
  // small talk
  ["hi", "greeting"],
  ["hello there", "greeting"],
  // topics not drawn yet must be said so, never a stand-in
  ["the human brain", "gap:bio.control.brain"],
  ["how does digestion work", "gap:bio.digestion.system"],
  ["the human ear", "gap:bio.sense.ear"],
  ["what is a nephron", "gap:bio.excretion.nephron"],
  ["double circulation", "gap:bio.circulation.double"],
  ["refraction through a prism", "gap:phy.optics.prism"],
  // a name shared by two lessons must reach the one the learner means
  ["the plant cell", "topic:plantcell3d"],
  ["an animal cell", "topic:animalcell3d"],
  ["water molecule", "topic:water3d"],
  ["triangular prism", "topic:prism3d"],
];

describe("route eval", () => {
  it("sends each real-sounding question to the right place", () => {
    const wrong = CASES.map(([q, want]) => ({ q, want, got: whereTo(q) })).filter((r) => r.want !== r.got);
    expect(wrong.map((r) => `"${r.q}" went to ${r.got}, wanted ${r.want}`)).toEqual([]);
  });

  it("covers a real spread: at least 40 questions across pictures, subjects, problems and gaps", () => {
    expect(CASES.length).toBeGreaterThanOrEqual(40);
    for (const prefix of ["topic:", "subject:", "solve", "greeting", "gap:"]) expect(CASES.some(([, w]) => w.startsWith(prefix)), prefix).toBe(true);
  });
});

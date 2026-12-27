/**
 * The start of a conversation: which subject, which topic, and then either "a problem I am stuck on" or "follow my class flow".
 * Subjects and topics are fixed data. Each topic has a short plan; every step of a plan is a real problem the tutor can read and
 * check (its text is a copy key), so a plan never promises something the tutor cannot teach.
 * Nothing here is sent anywhere. The learner's choices live in memory for the visit.
 */
export type SubjectId = "maths" | "physics" | "chemistry" | "biology" | "other";
export type TopicId = "light" | "electricity" | "motion" | "force" | "equations" | "circuits" | "solving" | "photosynthesis" | "butterfly" | "acids" | "watercycle" | "inventions" | "circuit3d" | "plantcell3d" | "animalcell3d" | "heart3d" | "lungs3d" | "jetengine3d" | "earth3d" | "atom3d" | "water3d" | "flower3d" | "solar3d" | "lever3d" | "dna3d" | "eye3d" | "neuron3d" | "kidney3d" | "roots3d" | "glucose3d" | "carbondioxide3d" | "methane3d" | "ammonia3d" | "oxygengas3d" | "hydrogengas3d" | "cube3d" | "cuboid3d" | "prism3d" | "pyramid3d" | "cylinder3d" | "cone3d" | "sphere3d";

export interface Subject {
  id: SubjectId;
  /** Whether guided lessons exist for it yet. A subject that is not ready is said so honestly. */
  ready: boolean;
  topics: TopicId[];
}

export interface PlanStep {
  id: string;
  /** Copy key of the problem text this step starts from (read by the same code as anything the learner types). */
  seedKey: string;
}

export interface Topic {
  id: TopicId;
  subject: SubjectId;
  /** Lower-case words that mean this topic when the learner types or says it. */
  words: string[];
  /** Problems the tutor can read and check, in order. Empty for an explainer topic. */
  plan: PlanStep[];
  /** An explainer topic plays this authored scene instead of a plan (see scene/library). */
  scene?: string;
}

export const SUBJECTS: Subject[] = [
  { id: "maths", ready: true, topics: ["equations", "solving", "cube3d", "cuboid3d", "prism3d", "pyramid3d", "cylinder3d", "cone3d", "sphere3d"] },
  { id: "physics", ready: true, topics: ["light", "electricity", "motion", "force", "circuits", "circuit3d", "jetengine3d", "solar3d", "lever3d"] },
  { id: "chemistry", ready: true, topics: ["acids", "atom3d", "water3d", "glucose3d", "carbondioxide3d", "methane3d", "ammonia3d", "oxygengas3d", "hydrogengas3d"] },
  { id: "biology", ready: true, topics: ["heart3d", "lungs3d", "animalcell3d", "plantcell3d", "photosynthesis", "butterfly", "flower3d", "dna3d", "eye3d", "neuron3d", "kidney3d", "roots3d"] },
  { id: "other", ready: true, topics: ["watercycle", "inventions", "earth3d"] },
];

export const TOPICS: Topic[] = [
  {
    id: "light",
    subject: "physics",
    words: ["light", "optics", "mirror", "mirrors", "lens", "lenses", "reflection", "refraction", "image", "ray", "rays"],
    plan: [
      { id: "mirror", seedKey: "ui.starter.mirror.text" },
      { id: "lens", seedKey: "ui.starter.lens.text" },
    ],
  },
  {
    id: "electricity",
    subject: "physics",
    words: ["electricity", "electric", "current", "circuit", "circuits", "ohm", "ohms", "voltage", "resistance", "resistor", "battery"],
    plan: [
      { id: "ohm", seedKey: "ui.seed.ohm.text" },
      { id: "ohm2", seedKey: "ui.seed.ohm2.text" },
    ],
  },
  {
    id: "motion",
    subject: "physics",
    words: ["motion", "speed", "velocity", "distance", "acceleration", "moving"],
    plan: [
      { id: "speed", seedKey: "ui.starter.speed.text" },
      { id: "speed2", seedKey: "ui.seed.speed2.text" },
    ],
  },
  {
    id: "force",
    subject: "physics",
    words: ["force", "forces", "newton", "newtons", "mass", "weight", "push", "pull"],
    plan: [
      { id: "force", seedKey: "ui.starter.force.text" },
      { id: "force2", seedKey: "ui.seed.force2.text" },
    ],
  },
  {
    id: "equations",
    subject: "maths",
    words: ["equation", "equations", "algebra", "linear", "unknown"],
    plan: [
      { id: "eq", seedKey: "ui.starter.equation.text" },
      { id: "eq2", seedKey: "ui.seed.eq2.text" },
    ],
  },
];

const explainer = (id: TopicId, subject: SubjectId, words: string[]): Topic => ({ id, subject, words, plan: [], scene: id });

TOPICS.push(
  explainer("circuits", "physics", ["series", "parallel"]),
  explainer("solving", "maths", ["undo", "undoing", "isolate"]),
  explainer("photosynthesis", "biology", ["photosynthesis", "chlorophyll", "plant", "plants", "leaf", "leaves"]),
  explainer("butterfly", "biology", ["butterfly", "butterflies", "caterpillar", "metamorphosis", "lifecycle"]),
  explainer("acids", "chemistry", ["acid", "acids", "base", "bases", "alkali", "alkalis", "ph", "litmus"]),
  explainer("watercycle", "other", ["water", "evaporation", "condensation", "precipitation", "rain", "cycle"]),
  explainer("inventions", "other", ["inventions", "invention", "timeline", "history", "inventors"]),
  explainer("circuit3d", "physics", ["bulb", "battery", "switch", "wires"]),
  explainer("plantcell3d", "biology", ["chloroplast", "chloroplasts", "vacuole", "plant", "wall", "plant cell", "plant cells"]),
  explainer("animalcell3d", "biology", ["cell", "cells", "organelle", "organelles", "nucleus", "mitochondria", "membrane", "cytoplasm", "golgi", "lysosome", "lysosomes", "reticulum", "endoplasmic", "animal", "animal cell", "animal cells"]),
  explainer("heart3d", "biology", ["heart", "cardiac", "atrium", "ventricle", "aorta", "pulse", "heartbeat"]),
  explainer("lungs3d", "biology", ["lungs", "lung", "breathing", "respiration", "diaphragm", "trachea", "windpipe"]),
  explainer("earth3d", "other", ["earth", "crust", "mantle", "core", "layers", "planet"]),
  explainer("atom3d", "chemistry", ["atom", "atoms", "proton", "protons", "neutron", "neutrons", "electron", "electrons", "nucleus"]),
  explainer("water3d", "chemistry", ["h2o", "oxygen", "hydrogen", "water molecule", "water molecules"]),
  explainer("flower3d", "biology", ["flower", "flowers", "petal", "petals", "stamen", "pollen", "sepal"]),
  explainer("solar3d", "physics", ["moon", "sun", "seasons", "orbit", "tilt", "solar", "day", "night"]),
  explainer("lever3d", "physics", ["lever", "levers", "fulcrum", "pivot", "machine", "machines"]),
  explainer("dna3d", "biology", ["dna", "helix", "gene", "genes", "genetic"]),
  explainer("eye3d", "biology", ["eye", "eyes", "retina", "cornea", "iris", "pupil", "vision", "eyeball"]),
  explainer("neuron3d", "biology", ["neuron", "neurons", "axon", "dendrite", "dendrites", "synapse", "nerve", "myelin"]),
  explainer("kidney3d", "biology", ["kidney", "kidneys", "renal", "urine", "ureter", "excretion"]),
  explainer("roots3d", "biology", ["roots", "taproot", "taproots", "root system", "root hair", "root hairs", "plant roots"]),
  explainer("glucose3d", "chemistry", ["glucose", "c6h12o6", "sugar", "dextrose", "carbohydrate"]),
  explainer("carbondioxide3d", "chemistry", ["co2", "carbon", "dioxide"]),
  explainer("methane3d", "chemistry", ["methane", "ch4"]),
  explainer("ammonia3d", "chemistry", ["ammonia", "nh3"]),
  explainer("oxygengas3d", "chemistry", ["o2"]),
  explainer("hydrogengas3d", "chemistry", ["h2"]),
  explainer("cube3d", "maths", ["cube", "cubes"]),
  explainer("cuboid3d", "maths", ["cuboid", "cuboids"]),
  explainer("prism3d", "maths", ["prism", "prisms"]),
  explainer("pyramid3d", "maths", ["pyramid", "pyramids"]),
  explainer("cylinder3d", "maths", ["cylinder", "cylinders"]),
  explainer("cone3d", "maths", ["cone", "cones"]),
  explainer("sphere3d", "maths", ["sphere", "spheres"]),
  explainer("jetengine3d", "physics", ["jet", "engine", "engines", "turbine", "thrust", "aeroplane", "airplane"]),
);

export const CLASSES = ["6", "7", "8", "9", "10", "11", "12"] as const;

export const subjectById = (id: string): Subject | undefined => SUBJECTS.find((s) => s.id === id);
export const topicById = (id: string): Topic | undefined => TOPICS.find((t) => t.id === id);

const SUBJECT_WORDS: Array<[SubjectId, string[]]> = [
  ["maths", ["maths", "math", "mathematics", "algebra", "arithmetic"]],
  ["physics", ["physics", "science"]],
  ["chemistry", ["chemistry", "chemical", "chemicals", "atoms", "molecules", "acids", "acid"]],
  ["biology", ["biology", "plants", "animals", "life"]],
];

const QUESTION_START = /^(what|why|how|explain|who|when|where|which|is|are|can|does|do|tell|whats)$/;

const FILLER = new Set(["i", "want", "to", "learn", "study", "please", "the", "some", "about", "lets", "let", "start", "with", "do", "like", "would", "need", "help", "me", "in", "my", "s", "us", "today", "now"]);

const words = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);

/**
 * Reads a short message as a subject, e.g. "maths" or "I want to learn physics". Only short messages count, so a real problem
 * that happens to contain "science" is never taken for a subject pick.
 */
export function matchSubject(text: string): SubjectId | null {
  const w = words(text);
  const core = w.filter((x) => !FILLER.has(x));
  // a subject pick is short and is not a question ("what is organic chemistry" is a question, not a pick); numbers mean a problem
  if (!core.length || core.length > 2 || w.length > 8 || /\d/.test(text) || QUESTION_START.test(w[0])) return null;
  for (const [id, keys] of SUBJECT_WORDS) if (core.some((x) => keys.includes(x))) return id;
  return null;
}

/** Reads a short message as a topic, e.g. "light" or "I want to learn about mirrors". Limited to the subject when one is given. */
export function matchTopic(text: string, subject?: SubjectId): Topic | null {
  return matchTopicScored(text, subject)?.t ?? null;
}

/** The same, with the strength of the match (a phrase counts double a word). */
export function matchTopicScored(text: string, subject?: SubjectId): { t: Topic; n: number } | null {
  const w = words(text);
  if (!w.length || w.length > 7 || /\d/.test(text)) return null;
  const pool = TOPICS.filter((t) => !subject || t.subject === subject);
  const hay = ` ${w.join(" ")} `;
  // a word with a space in it is a phrase ("plant cell"): it counts double, so a specific phrase beats a tie on one shared word
  const scored = pool
    .map((t) => ({ t, n: w.filter((x) => t.words.includes(x)).length + 2 * t.words.filter((p) => p.includes(" ") && hay.includes(` ${p} `)).length }))
    .filter((s) => s.n > 0)
    .sort((a, b) => b.n - a.n);
  return scored[0] ?? null;
}

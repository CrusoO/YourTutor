import { SHAPE_EXAMPLES } from "./scene/shape/examples";

/**
 * Demo answers for 3D objects: each is what a live planner would send for a question about a thing with parts, built from the shape
 * language's example objects. Fixed text, no model. The words are plain descriptions, marked "written by a model, not checked".
 */
interface DemoObject {
  match: RegExp;
  example: string;
  title: string;
  parts: Record<string, [label: string, meaning: string]>;
  beats: Array<[say: string, reveals: string[]]>;
}

export const DEMO_OBJECTS: DemoObject[] = [
  {
    match: /heart|cardiac/i,
    example: "heart",
    title: "The heart",
    parts: {
      "right-atrium": ["Right atrium", "It receives blood coming back from the body."],
      "right-ventricle": ["Right ventricle", "It pumps that blood to the lungs to pick up oxygen."],
      "left-atrium": ["Left atrium", "It receives fresh, oxygen-rich blood from the lungs."],
      "left-ventricle": ["Left ventricle", "The strongest chamber. It pumps blood out to the whole body."],
      aorta: ["Aorta", "The big artery that carries blood from the heart to the body."],
    },
    beats: [
      ["Blood returns from the body into the right atrium.", ["right-atrium"]],
      ["The right ventricle pumps it to the lungs to pick up oxygen.", ["right-ventricle"]],
      ["Oxygen-rich blood comes back into the left atrium.", ["left-atrium"]],
      ["The strong left ventricle pushes it out to the whole body.", ["left-ventricle"]],
      ["It leaves through the aorta, the body's largest artery.", ["aorta"]],
    ],
  },
  {
    match: /lung|breath|breathing/i,
    example: "lungs",
    title: "The lungs",
    parts: {
      "right-lung": ["Right lung", "It takes in air and passes oxygen into the blood."],
      "left-lung": ["Left lung", "A little smaller, to leave room for the heart."],
    },
    beats: [
      ["You have two lungs. The right one is a little bigger.", ["right-lung"]],
      ["The left lung is smaller, to leave room for the heart.", ["left-lung"]],
    ],
  },
  {
    match: /rocket|spaceship|launch/i,
    example: "rocket",
    title: "A rocket",
    parts: {
      nose: ["Nose cone", "A pointed tip that slices through the air."],
      body: ["Body", "Holds the fuel and everything the rocket carries."],
      fins: ["Fins", "They keep the rocket flying straight."],
      engine: ["Engine", "Burns fuel and pushes hot gas down, which pushes the rocket up."],
    },
    beats: [
      ["The nose cone is shaped to slice through the air.", ["nose"]],
      ["The body holds the fuel and the cargo.", ["body"]],
      ["Fins keep the rocket flying straight.", ["fins"]],
      ["The engine pushes hot gas down, so the rocket goes up.", ["engine"]],
    ],
  },
  {
    match: /tooth|teeth/i,
    example: "tooth",
    title: "A tooth",
    parts: {
      crown: ["Crown", "The part you can see, covered in hard enamel."],
      root: ["Root", "Holds the tooth firmly in the jaw."],
    },
    beats: [
      ["The crown is the part you see. It is covered in hard enamel.", ["crown"]],
      ["The root holds the tooth firmly in your jaw.", ["root"]],
    ],
  },
  {
    match: /artery|vein|vessel|blood vessel|branch/i,
    example: "y-branch",
    title: "A blood vessel that splits",
    parts: {
      trunk: ["Main vessel", "A wide vessel carrying blood."],
      "left-branch": ["Left branch", "One of the two smaller vessels it splits into."],
      "right-branch": ["Right branch", "The other smaller vessel."],
    },
    beats: [
      ["Blood flows along a wide main vessel.", ["trunk"]],
      ["It splits, and one branch goes left.", ["left-branch"]],
      ["The other branch goes right, so blood reaches more places.", ["right-branch"]],
    ],
  },
];

/** The wire format for the object a demo question asks about, or null. */
export function demoObjectWire(question: string): unknown | null {
  const d = DEMO_OBJECTS.find((o) => o.match.test(question));
  if (!d) return null;
  const ex = SHAPE_EXAMPLES.find((e) => e.id === d.example);
  if (!ex) return null;
  return {
    kind: "scene",
    scene: {
      concept: "object3d",
      title: d.title,
      provenance: "model",
      shape: ex.spec,
      parts: Object.entries(d.parts).map(([id, [label, meaning]]) => ({ id, label, meaning })),
      beats: d.beats.map(([say, reveals]) => ({ say, reveals })),
    },
  };
}

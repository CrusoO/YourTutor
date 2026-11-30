import { SHAPE_EXAMPLES } from "./scene/shape/examples";
import type { Action } from "./scene/types";

/**
 * Demo answers for 3D objects: each is what a live planner would send for a question about a thing with parts, built from the shape
 * language's example objects. Fixed text, no model. Each beat is a few sentences and the object acts them out (blood flows, the
 * lungs breathe, the engine fires). The words are plain descriptions, marked "written by a model, not checked".
 */
type DemoBeat = [say: string, reveals: string[], acts?: Action[]];

interface DemoObject {
  match: RegExp;
  example: string;
  /** When set, the scene names an object from our own library (a built-by-maths one) instead of sending a shape. */
  object?: string;
  title: string;
  parts: Record<string, [label: string, meaning: string]>;
  beats: DemoBeat[];
}

export const DEMO_OBJECTS: DemoObject[] = [
  {
    match: /heart|cardiac/i,
    example: "heart",
    // the realistic heart built by maths (see scene/heart3d.ts), not a shape written as data
    object: "heart",
    title: "How the heart pumps blood",
    parts: {
      "vena-cava": ["Vena cava", "The two big veins that bring blood back from the body to the right side of the heart."],
      "right-atrium": ["Right atrium", "A small chamber that collects blood returning from the body."],
      "right-ventricle": ["Right ventricle", "It pumps that blood to the lungs to pick up oxygen."],
      "pulmonary-artery": ["Pulmonary artery", "Carries blood from the right ventricle to the lungs."],
      "left-atrium": ["Left atrium", "Collects fresh, oxygen-rich blood coming back from the lungs."],
      "left-ventricle": ["Left ventricle", "The strongest chamber. It pushes blood out to the whole body."],
      aorta: ["Aorta", "The biggest artery. It carries blood from the heart to the body."],
    },
    beats: [
      ["Blood that has delivered its oxygen to your body comes back to the heart through two big veins, together called the vena cava. They bring it to the right side of the heart.", ["vena-cava"], [{ kind: "glow", part: "vena-cava", tone: "info" }]],
      ["The blood first collects in the right atrium, a small chamber that works like a waiting room.", ["right-atrium"], [{ kind: "glow", part: "right-atrium", tone: "info" }]],
      ["Then the right atrium squeezes and the blood drops into the right ventricle. We have made the heart see-through, so you can watch the blue, low-oxygen blood move.", ["right-ventricle"], [{ kind: "xray" }, { kind: "flow", via: ["vena-cava", "right-atrium", "right-ventricle"], tone: "info" }, { kind: "pulse", part: "right-ventricle" }]],
      ["The right ventricle pushes the blood up the pulmonary artery to the lungs, where it picks up fresh oxygen.", ["pulmonary-artery"], [{ kind: "xray" }, { kind: "flow", via: ["right-ventricle", "pulmonary-artery"], tone: "info" }]],
      ["Back from the lungs, the blood is full of oxygen. It collects in the left atrium, the second waiting room, this time for oxygen-rich blood.", ["left-atrium"], [{ kind: "glow", part: "left-atrium", tone: "danger" }]],
      ["Next it drops into the left ventricle. This is the strongest part of the heart, with a thick muscle wall, because it has to push blood all around your body. See how hard it squeezes.", ["left-ventricle"], [{ kind: "xray" }, { kind: "flow", via: ["left-atrium", "left-ventricle"], tone: "danger" }, { kind: "pulse", part: "left-ventricle", amount: "large" }]],
      ["The blood leaves through the aorta, the biggest artery in the body. From here it travels to your brain, your muscles and every other part of you. Look closely at the aorta.", ["aorta"], [{ kind: "focus", part: "aorta" }, { kind: "flow", via: ["left-ventricle", "aorta"], tone: "danger", speed: "fast" }]],
      ["Now watch the whole heart at work. Both sides beat together: the chambers fill, then squeeze. That is the lub-dub sound a doctor hears. At rest it happens roughly seventy times a minute, all day and all night.", [], [{ kind: "pulse", part: "left-ventricle" }, { kind: "pulse", part: "right-ventricle" }, { kind: "flow", via: ["left-ventricle", "aorta"], tone: "danger" }]],
    ],
  },
  {
    match: /lung|breath|breathing/i,
    example: "lungs",
    // realistic lungs built by maths (see scene/lungs3d.ts)
    object: "lungs",
    title: "How the lungs breathe",
    parts: {
      trachea: ["Windpipe", "The tube that carries air down from your nose and mouth, then splits into two airways."],
      "right-lung": ["Right lung", "A little larger. It takes in air and passes oxygen into the blood."],
      "left-lung": ["Left lung", "A little smaller, to leave room for the heart."],
      diaphragm: ["Diaphragm", "The big muscle under the lungs. When it flattens, air is pulled in."],
    },
    beats: [
      ["Air comes in through your nose and mouth and goes down the windpipe. Lower down, the windpipe splits into two airways, one for each lung. We have made the lungs see-through so you can follow the air.", ["trachea"], [{ kind: "xray" }, { kind: "flow", via: ["trachea", "right-lung"], tone: "glass" }, { kind: "flow", via: ["trachea", "left-lung"], tone: "glass" }]],
      ["You have two lungs. The right lung is slightly larger. The airways keep branching inside it, like the branches of a tree, until they are tiny. Watch it swell as the air arrives.", ["right-lung"], [{ kind: "pulse", part: "right-lung", amount: "large", speed: "slow" }, { kind: "glow", part: "right-lung", tone: "info" }]],
      ["The left lung is a little smaller to leave room for your heart. Together they move oxygen from the air into your blood, and carry carbon dioxide out of it.", ["left-lung"], [{ kind: "pulse", part: "left-lung", amount: "large", speed: "slow" }, { kind: "glow", part: "left-lung", tone: "info" }]],
      ["Under the lungs is the diaphragm, a big dome-shaped muscle. When it tightens and flattens, it pulls the lungs down and wider, so air rushes in. That is breathing in.", ["diaphragm"], [{ kind: "focus", part: "diaphragm" }, { kind: "slide", part: "diaphragm", dir: "down", amount: "small", speed: "slow" }]],
      ["Breathe in, and both lungs swell. Breathe out, and they shrink back. You do this about fifteen times every minute without ever thinking about it.", [], [{ kind: "pulse", part: "right-lung", amount: "large", speed: "slow" }, { kind: "pulse", part: "left-lung", amount: "large", speed: "slow" }, { kind: "slide", part: "diaphragm", dir: "down", amount: "small", speed: "slow" }]],
    ],
  },
  {
    match: /rocket|spaceship|launch/i,
    example: "rocket",
    title: "How a rocket lifts off",
    parts: {
      nose: ["Nose cone", "A pointed tip that slices through the air."],
      body: ["Body", "Holds the fuel and everything the rocket carries."],
      fins: ["Fins", "They keep the rocket flying straight."],
      engine: ["Engine", "Burns fuel and pushes hot gas down, which pushes the rocket up."],
    },
    beats: [
      ["A rocket starts with the nose cone. Its pointed shape slices through the air, so less of the engine push is wasted fighting the air.", ["nose"], [{ kind: "glow", part: "nose" }]],
      ["The long body holds tanks of fuel and the cargo, such as a satellite or astronauts. At the start, most of a rocket's weight is fuel.", ["body"], [{ kind: "glow", part: "body" }]],
      ["Fins at the bottom keep the rocket flying straight, a bit like the feathers on an arrow.", ["fins"], [{ kind: "glow", part: "fins" }]],
      ["The engine burns the fuel and shoots hot gas downwards, very fast. By Newton's third law, the gas pushes the rocket upwards with an equal force. See the fuel flow down into the engine.", ["engine"], [{ kind: "flow", via: ["body", "engine"], tone: "warning", speed: "fast" }, { kind: "glow", part: "engine", tone: "warning" }]],
      ["Liftoff! As long as the engine pushes up harder than gravity pulls down, the rocket speeds up and climbs.", [], [{ kind: "slide", dir: "up", amount: "large", repeat: "restart" }, { kind: "glow", part: "engine", tone: "warning", speed: "fast" }]],
    ],
  },
  {
    match: /tooth|teeth/i,
    example: "tooth",
    title: "Parts of a tooth",
    parts: {
      crown: ["Crown", "The part you can see, covered in hard enamel."],
      root: ["Root", "Holds the tooth firmly in the jaw."],
    },
    beats: [
      ["The crown is the part of the tooth you can see. It is covered by enamel, the hardest material in your body, which protects the tooth from everything you chew.", ["crown"], [{ kind: "glow", part: "crown", tone: "warning" }]],
      ["Below the gum is the root. It anchors the tooth firmly in your jawbone. Some back teeth have two roots, to grip even harder.", ["root"], [{ kind: "glow", part: "root", tone: "warning" }]],
      ["When you bite, the crown takes the force and the root passes it into your jaw, so the tooth stays steady. Watch the crown press down.", [], [{ kind: "slide", part: "crown", dir: "down", amount: "small" }]],
    ],
  },
  {
    match: /artery|vein|vessel|blood vessel|branch/i,
    example: "y-branch",
    title: "How blood vessels branch",
    parts: {
      trunk: ["Main vessel", "A wide vessel carrying blood."],
      "left-branch": ["Left branch", "One of the two narrower vessels it splits into."],
      "right-branch": ["Right branch", "The other narrower vessel."],
    },
    beats: [
      ["Blood travels through tubes called blood vessels. This wide one is like a main road, carrying a lot of blood at once.", ["trunk"], [{ kind: "glow", part: "trunk", tone: "danger" }]],
      ["Then the vessel splits. Each branch is narrower, so the blood spreads out toward different places. Watch the blood take the left branch.", ["left-branch"], [{ kind: "flow", via: ["trunk", "left-branch"], tone: "danger" }]],
      ["The other branch goes the opposite way. Vessels keep branching again and again until they are as thin as a hair, so oxygen can reach every tiny corner of the body.", ["right-branch"], [{ kind: "flow", via: ["trunk", "right-branch"], tone: "danger" }]],
      ["Now see both at once. Where the vessel splits, the flow divides between the two branches.", [], [{ kind: "flow", via: ["trunk", "left-branch"], tone: "danger" }, { kind: "flow", via: ["trunk", "right-branch"], tone: "danger" }]],
    ],
  },
];

/** The wire format for the object a demo question asks about, or null. */
export function demoObjectWire(question: string): unknown | null {
  const d = DEMO_OBJECTS.find((o) => o.match.test(question));
  if (!d) return null;
  const ex = d.object ? undefined : SHAPE_EXAMPLES.find((e) => e.id === d.example);
  if (!d.object && !ex) return null;
  return {
    kind: "scene",
    scene: {
      concept: "object3d",
      title: d.title,
      provenance: "model",
      ...(d.object ? { object: d.object } : { shape: ex!.spec }),
      parts: Object.entries(d.parts).map(([id, [label, meaning]]) => ({ id, label, meaning })),
      beats: d.beats.map(([say, reveals, acts]) => (acts ? { say, reveals, acts } : { say, reveals })),
    },
  };
}

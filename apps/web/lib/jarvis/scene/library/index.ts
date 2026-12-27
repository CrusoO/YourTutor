import { dynamicScene, sceneText } from "../author";
import { DEMO_OBJECTS } from "../../demo-shapes";
import type { Scene } from "../types";

/**
 * The first authored scenes (Speed A, the factory). Each is written by our team and marked `unreviewed` until a subject reviewer
 * approves it: the screen says so, and nothing here may be marked `reviewed` without that approval.
 * Text is English; other languages add their own table for the same keys.
 */

const photosynthesis = (): Scene => {
  const t = sceneText("photosynthesis");
  return {
    id: "photosynthesis",
    subject: "biology",
    topic: "photosynthesis",
    concept: "process",
    loop: false,
    provenance: "unreviewed",
    title: t("How a plant makes food"),
    stages: [
      { id: "light", label: t("Leaf absorbs sunlight"), meaning: t("Chlorophyll, the green pigment in leaves, captures energy from sunlight.") },
      { id: "intake", label: t("Takes in water and CO2"), meaning: t("Roots take in water from the soil. Leaves take in carbon dioxide from the air.") },
      { id: "glucose", label: t("Makes glucose (sugar)"), meaning: t("The plant uses the light energy to turn water and carbon dioxide into glucose, a sugar it uses as food.") },
      { id: "oxygen", label: t("Releases oxygen"), meaning: t("Oxygen is made along the way and is released into the air.") },
    ],
    beats: [
      { say: t("Plants make their own food using sunlight. First, chlorophyll in the leaf captures the light."), reveals: ["light"] },
      { say: t("The plant takes in water through its roots and carbon dioxide from the air."), reveals: ["intake"] },
      { say: t("Using the light energy, it turns them into glucose, a sugar it uses as food."), reveals: ["glucose"] },
      { say: t("It also releases oxygen, which animals and people breathe."), reveals: ["oxygen"] },
    ],
  };
};

const butterfly = (): Scene => {
  const t = sceneText("butterfly");
  return {
    id: "butterfly",
    subject: "biology",
    topic: "butterfly",
    concept: "process",
    loop: true,
    provenance: "unreviewed",
    title: t("Life cycle of a butterfly"),
    stages: [
      { id: "egg", label: t("Egg"), meaning: t("The female butterfly lays tiny eggs, usually on a plant the young will eat.") },
      { id: "larva", label: t("Caterpillar (larva)"), meaning: t("The egg hatches into a caterpillar. It eats a lot and grows quickly.") },
      { id: "pupa", label: t("Chrysalis (pupa)"), meaning: t("The caterpillar forms a hard case called a chrysalis. Inside, its body changes completely.") },
      { id: "adult", label: t("Adult butterfly"), meaning: t("A butterfly comes out. It can fly, find a mate and lay eggs, and the cycle starts again.") },
    ],
    beats: [
      { say: t("A butterfly's life is a cycle with four stages. It starts with an egg."), reveals: ["egg"] },
      { say: t("The egg hatches into a caterpillar, which eats and grows."), reveals: ["larva"] },
      { say: t("Then it becomes a chrysalis. Inside, its body changes completely."), reveals: ["pupa"] },
      { say: t("An adult butterfly comes out, lays eggs, and the cycle begins again."), reveals: ["adult"] },
    ],
  };
};

const acids = (): Scene => {
  const t = sceneText("acids");
  return {
    id: "acids",
    subject: "chemistry",
    topic: "acids",
    concept: "comparison",
    provenance: "unreviewed",
    title: t("Acids and bases"),
    left: t("Acids"),
    right: t("Bases"),
    rows: [
      { id: "ph", aspect: t("pH value"), left: t("Below 7"), right: t("Above 7"), meaning: t("The pH scale runs from 0 to 14. Below 7 is acidic, above 7 is basic, and 7 is neutral.") },
      { id: "litmus", aspect: t("Litmus paper"), left: t("Turns blue litmus red"), right: t("Turns red litmus blue"), meaning: t("Litmus is a dye that changes colour. Acids turn blue litmus red. Bases turn red litmus blue.") },
      { id: "ions", aspect: t("In water"), left: t("Give H+ ions"), right: t("Give OH- ions"), meaning: t("Acids release hydrogen ions, written H+, in water. Bases release hydroxide ions, written OH-.") },
      { id: "example", aspect: t("Everyday example"), left: t("Lemon juice"), right: t("Soap"), meaning: t("Lemon juice and vinegar are acids. Soap and baking soda are bases.") },
    ],
    beats: [
      { say: t("Acids and bases are two kinds of chemicals. The pH scale tells them apart: below 7 is an acid, above 7 is a base."), reveals: ["head", "ph"] },
      { say: t("Litmus paper shows the difference. Acids turn blue litmus red, and bases turn red litmus blue."), reveals: ["litmus"] },
      { say: t("In water, acids give hydrogen ions and bases give hydroxide ions."), reveals: ["ions"] },
      { say: t("Lemon juice is an acid. Soap is a base."), reveals: ["example"] },
    ],
  };
};

const watercycle = (): Scene => {
  const t = sceneText("watercycle");
  return {
    id: "watercycle",
    subject: "other",
    topic: "watercycle",
    concept: "process",
    loop: true,
    provenance: "unreviewed",
    title: t("The water cycle"),
    stages: [
      { id: "evap", label: t("Evaporation"), meaning: t("The sun warms water in oceans, lakes and rivers. It turns into water vapour and rises.") },
      { id: "cond", label: t("Condensation"), meaning: t("High in the air the vapour cools and turns back into tiny drops of water. They gather to make clouds.") },
      { id: "precip", label: t("Precipitation"), meaning: t("Water falls from the clouds as rain, snow or hail.") },
      { id: "collect", label: t("Collection"), meaning: t("Water gathers in rivers, lakes, oceans and the ground, ready to evaporate again.") },
    ],
    beats: [
      { say: t("Water keeps moving around the Earth in a cycle. The sun warms water and it evaporates into vapour."), reveals: ["evap"] },
      { say: t("High up it cools and condenses into tiny drops that form clouds."), reveals: ["cond"] },
      { say: t("When the drops get heavy, water falls as rain, snow or hail."), reveals: ["precip"] },
      { say: t("It collects in rivers, lakes, oceans and the ground, and the cycle starts again."), reveals: ["collect"] },
    ],
  };
};

const inventions = (): Scene => {
  const t = sceneText("inventions");
  return {
    id: "inventions",
    subject: "other",
    topic: "inventions",
    concept: "timeline",
    provenance: "unreviewed",
    title: t("Inventions that changed the world"),
    events: [
      { id: "phone", when: t("1876"), label: t("Telephone"), meaning: t("In 1876 Alexander Graham Bell was granted the first United States patent for the telephone.") },
      { id: "flight", when: t("1903"), label: t("First powered flight"), meaning: t("In 1903 the Wright brothers made the first controlled flight of a powered aeroplane.") },
      { id: "moon", when: t("1969"), label: t("First Moon landing"), meaning: t("In 1969 the Apollo 11 astronauts Neil Armstrong and Buzz Aldrin landed on the Moon.") },
      { id: "web", when: t("1989"), label: t("World Wide Web proposed"), meaning: t("In 1989 Tim Berners-Lee proposed the World Wide Web, a way of sharing documents across the internet.") },
    ],
    beats: [
      { say: t("Here are four inventions and events that changed how people talk and travel. First, the telephone, in 1876."), reveals: ["phone"] },
      { say: t("In 1903, the Wright brothers made the first powered flight."), reveals: ["flight"] },
      { say: t("In 1969, people first landed on the Moon."), reveals: ["moon"] },
      { say: t("And in 1989, the World Wide Web was proposed."), reveals: ["web"] },
    ],
  };
};

const solving = (): Scene => {
  const t = sceneText("solving");
  return {
    id: "solving",
    subject: "maths",
    topic: "solving",
    concept: "process",
    loop: false,
    provenance: "unreviewed",
    title: t("Solving 2x + 5 = 17"),
    stages: [
      { id: "start", label: t("2x + 5 = 17"), meaning: t("This is the equation. We want to get x on its own.") },
      { id: "sub", label: t("Subtract 5 from both sides"), meaning: t("To undo the plus 5, subtract 5 from both sides. That gives 2x = 12.") },
      { id: "div", label: t("Divide both sides by 2"), meaning: t("To undo the multiplying by 2, divide both sides by 2. That gives x = 6.") },
      { id: "check", label: t("Check: 2 × 6 + 5 = 17"), meaning: t("Put x = 6 back into the equation. 2 times 6 plus 5 is 17, so the answer is right.") },
    ],
    beats: [
      { say: t("We want to find x in 2x + 5 = 17. The idea is to undo what was done to x, one step at a time."), reveals: ["start"] },
      { say: t("First undo the plus 5 by subtracting 5 from both sides. Now we have 2x = 12."), reveals: ["sub"] },
      { say: t("Then undo the times 2 by dividing both sides by 2. So x = 6."), reveals: ["div"] },
      { say: t("Always check. Put 6 back in: 2 times 6 plus 5 is 17. It works."), reveals: ["check"] },
    ],
  };
};

const circuits = (): Scene => {
  const t = sceneText("circuits");
  return {
    id: "circuits",
    subject: "physics",
    topic: "circuits",
    concept: "comparison",
    provenance: "unreviewed",
    title: t("Series and parallel circuits"),
    left: t("Series"),
    right: t("Parallel"),
    rows: [
      { id: "path", aspect: t("Paths for current"), left: t("One path"), right: t("More than one path"), meaning: t("In a series circuit the current has only one path to follow. In a parallel circuit it can take more than one path.") },
      { id: "fail", aspect: t("One bulb breaks"), left: t("All go out"), right: t("The others stay on"), meaning: t("In series, a break anywhere stops the whole circuit. In parallel, the other branches keep working.") },
      { id: "current", aspect: t("Current"), left: t("Same everywhere"), right: t("Splits between paths"), meaning: t("In series the same current flows through every part. In parallel the current splits between the branches.") },
      { id: "voltage", aspect: t("Voltage"), left: t("Shared between parts"), right: t("Same across each branch"), meaning: t("In series the battery's voltage is shared between the parts. In parallel every branch gets the full voltage.") },
    ],
    beats: [
      { say: t("There are two basic ways to connect parts in a circuit: in series and in parallel. In series, the current has one path. In parallel, it has more than one."), reveals: ["head", "path"] },
      { say: t("If one bulb breaks in series, they all go out. In parallel, the others stay on."), reveals: ["fail"] },
      { say: t("In series the current is the same everywhere. In parallel it splits between the paths."), reveals: ["current"] },
      { say: t("And the voltage is shared in series, but every branch gets the full voltage in parallel."), reveals: ["voltage"] },
    ],
  };
};


const circuit3d = (): Scene => {
  const t = sceneText("circuit3d");
  return {
    id: "circuit3d",
    subject: "physics",
    topic: "circuit3d",
    concept: "object3d",
    objectId: "circuit",
    provenance: "unreviewed",
    title: t("A simple electric circuit"),
    parts: [
      { id: "battery", label: t("Battery"), meaning: t("The battery pushes the current round the circuit. It gives the charges their energy.") },
      { id: "wires", label: t("Wires"), meaning: t("Wires carry the current. They are made of metal because metal lets charge flow easily.") },
      { id: "switch", label: t("Switch"), meaning: t("The switch opens and closes the circuit. Current only flows when the switch is closed.") },
      { id: "bulb", label: t("Bulb"), meaning: t("The bulb's thin filament gets hot and glows when current flows through it.") },
    ],
    beats: [
      { say: t("Every circuit needs a source of energy. This battery pushes the current round."), reveals: ["battery"] },
      { say: t("Wires join everything into a loop and carry the current."), reveals: ["wires"] },
      { say: t("The switch opens and closes the loop. Current flows only when it is closed."), reveals: ["switch"] },
      { say: t("The bulb turns electrical energy into light and heat."), reveals: ["bulb"] },
    ],
  };
};

const plantcell3d = (): Scene => {
  const t = sceneText("plantcell3d");
  return {
    id: "plantcell3d",
    subject: "biology",
    topic: "plantcell3d",
    concept: "object3d",
    objectId: "plant-cell", // built by maths: see scene/cells3d.ts
    provenance: "unreviewed",
    title: t("Inside a plant cell"),
    parts: [
      { id: "cell-wall", label: t("Cell wall"), meaning: t("A stiff outer layer that gives a plant cell its shape and protects it.") },
      { id: "cell-membrane", label: t("Cell membrane"), meaning: t("The thin layer just inside the wall. It controls what goes in and out.") },
      { id: "vacuole", label: t("Vacuole"), meaning: t("A large sac that stores water and keeps the cell firm.") },
      { id: "nucleus", label: t("Nucleus"), meaning: t("The control centre. It holds the cell's instructions, called DNA.") },
      { id: "chloroplast", label: t("Chloroplasts"), meaning: t("They hold chlorophyll and make food from sunlight by photosynthesis.") },
      { id: "mitochondrion", label: t("Mitochondria"), meaning: t("They release energy from food so the cell can work.") },
    ],
    beats: [
      { say: t("A plant cell has a stiff cell wall on the outside, which gives it its shape."), reveals: ["cell-wall"], acts: [{ kind: "glow", part: "cell-wall", tone: "teal" }] },
      { say: t("Just inside is the cell membrane, which controls what goes in and out."), reveals: ["cell-membrane"], acts: [{ kind: "glow", part: "cell-membrane", tone: "info" }] },
      { say: t("The big vacuole stores water and keeps the cell firm."), reveals: ["vacuole"], acts: [{ kind: "focus", part: "vacuole" }] },
      { say: t("The nucleus is the control centre."), reveals: ["nucleus"], acts: [{ kind: "focus", part: "nucleus" }, { kind: "glow", part: "nucleus", tone: "info" }] },
      { say: t("Chloroplasts make food from sunlight. Animal cells do not have them."), reveals: ["chloroplast"], acts: [{ kind: "glow", part: "chloroplast", tone: "teal" }] },
      { say: t("And mitochondria release energy for the cell."), reveals: ["mitochondrion"], acts: [{ kind: "flow", via: ["chloroplast", "mitochondrion"], tone: "warning" }, { kind: "pulse", part: "mitochondrion" }] },
    ],
  };
};

const animalcell3d = (): Scene => {
  const t = sceneText("animalcell3d");
  return {
    id: "animalcell3d",
    subject: "biology",
    topic: "animalcell3d",
    concept: "object3d",
    objectId: "animal-cell", // built by maths: see scene/cells3d.ts
    provenance: "unreviewed",
    title: t("Inside an animal cell"),
    parts: [
      { id: "cell-membrane", label: t("Cell membrane"), meaning: t("The thin outer layer of the cell. It controls what goes into the cell and what leaves it.") },
      { id: "nucleus", label: t("Nucleus"), meaning: t("It holds the cell's instructions, called DNA, and controls what the cell does.") },
      { id: "mitochondrion", label: t("Mitochondria"), meaning: t("They release energy from food, so the cell has energy to work.") },
      { id: "endoplasmic-reticulum", label: t("Endoplasmic reticulum"), meaning: t("Folded tubes that help build proteins and move them around the cell.") },
      { id: "golgi-body", label: t("Golgi body"), meaning: t("It sorts and packs what the cell has made and sends it on its way.") },
      { id: "lysosome", label: t("Lysosomes"), meaning: t("Small clean-up bags that break down waste and worn-out parts.") },
    ],
    beats: [
      { say: t("This is an animal cell. Around it is the cell membrane, which controls what goes in and what comes out."), reveals: ["cell-membrane"], acts: [{ kind: "glow", part: "cell-membrane", tone: "danger" }] },
      { say: t("The nucleus is the control centre. It holds the instructions the cell follows."), reveals: ["nucleus"], acts: [{ kind: "focus", part: "nucleus" }, { kind: "glow", part: "nucleus", tone: "info" }] },
      { say: t("Mitochondria release energy from food."), reveals: ["mitochondrion"], acts: [{ kind: "pulse", part: "mitochondrion" }, { kind: "glow", part: "mitochondrion", tone: "warning" }] },
      { say: t("Folded tubes wrap around the nucleus. This is the endoplasmic reticulum, which helps build proteins."), reveals: ["endoplasmic-reticulum"], acts: [{ kind: "focus", part: "endoplasmic-reticulum" }] },
      { say: t("The Golgi body works like a post office. It sorts and packs what the cell has made and sends it out."), reveals: ["golgi-body"], acts: [{ kind: "flow", via: ["endoplasmic-reticulum", "golgi-body", "cell-membrane"], tone: "warning" }] },
      { say: t("Lysosomes are the clean-up crew. They break down waste so the cell stays tidy."), reveals: ["lysosome"], acts: [{ kind: "glow", part: "lysosome", tone: "teal" }] },
    ],
  };
};

/**
 * The heart and the lungs as lessons: the same realistic objects and the same words as their demo answers, written once (demo-shapes.ts) and
 * turned into authored scenes here, so the lesson, its recordings and the demo can never say different things.
 */
const fromDemo = (key: string, id: string, objectId: string, subject: string): (() => Scene) => () => {
  const d = DEMO_OBJECTS.find((o) => o.object === objectId);
  if (!d) throw new Error(`no demo for ${objectId}`);
  const t = sceneText(key);
  return {
    id,
    subject,
    topic: id,
    concept: "object3d",
    objectId,
    provenance: "unreviewed",
    title: t(d.title),
    parts: Object.entries(d.parts).map(([pid, [label, meaning]]) => ({ id: pid, label: t(label), meaning: t(meaning) })),
    beats: d.beats.map(([say, reveals, acts]) => ({ say: t(say), reveals, ...(acts?.length ? { acts } : {}) })),
  };
};
const heart3d = fromDemo("heart3d", "heart3d", "heart", "biology");
const lungs3d = fromDemo("lungs3d", "lungs3d", "lungs", "biology");
const eye3d = fromDemo("eye3d", "eye3d", "eye", "biology");
const neuron3d = fromDemo("neuron3d", "neuron3d", "neuron", "biology");
const kidney3d = fromDemo("kidney3d", "kidney3d", "kidney", "biology");
const roots3d = fromDemo("roots3d", "roots3d", "roots", "biology");
const glucose3d = fromDemo("glucose3d", "glucose3d", "glucose", "chemistry");
const carbondioxide3d = fromDemo("carbondioxide3d", "carbondioxide3d", "carbon-dioxide", "chemistry");
const methane3d = fromDemo("methane3d", "methane3d", "methane", "chemistry");
const ammonia3d = fromDemo("ammonia3d", "ammonia3d", "ammonia", "chemistry");
const oxygengas3d = fromDemo("oxygengas3d", "oxygengas3d", "oxygen-molecule", "chemistry");
const hydrogengas3d = fromDemo("hydrogengas3d", "hydrogengas3d", "hydrogen-molecule", "chemistry");
const cube3d = fromDemo("cube3d", "cube3d", "cube", "maths");
const cuboid3d = fromDemo("cuboid3d", "cuboid3d", "cuboid", "maths");
const prism3d = fromDemo("prism3d", "prism3d", "triangular-prism", "maths");
const pyramid3d = fromDemo("pyramid3d", "pyramid3d", "square-pyramid", "maths");
const cylinder3d = fromDemo("cylinder3d", "cylinder3d", "cylinder", "maths");
const cone3d = fromDemo("cone3d", "cone3d", "cone", "maths");
const sphere3d = fromDemo("sphere3d", "sphere3d", "sphere", "maths");

const jetengine3d = (): Scene => {
  const t = sceneText("jetengine3d");
  return {
    id: "jetengine3d",
    subject: "physics",
    topic: "jetengine3d",
    concept: "object3d",
    objectId: "jetengine",
    provenance: "unreviewed",
    title: t("How a jet engine works"),
    parts: [
      { id: "casing", label: t("Casing"), meaning: t("The outer shell guides the air through the engine.") },
      { id: "fan", label: t("Fan"), meaning: t("The big fan at the front pulls air in and pushes some of it around the engine.") },
      { id: "compressor", label: t("Compressor"), meaning: t("The compressor squeezes the air into a smaller space, which makes it hot and high in pressure.") },
      { id: "combustor", label: t("Combustor"), meaning: t("Fuel is sprayed into the compressed air and burns, making very hot gas.") },
      { id: "turbine", label: t("Turbine"), meaning: t("The hot gas spins the turbine, which turns the fan and the compressor through a shaft.") },
      { id: "nozzle", label: t("Nozzle"), meaning: t("The gas rushes out of the back. The push forward that this gives the engine is called thrust.") },
    ],
    beats: [
      { say: t("A jet engine sits inside a casing that guides the air through it."), reveals: ["casing"] },
      { say: t("At the front, a big fan pulls air in."), reveals: ["fan"] },
      { say: t("The compressor squeezes the air, making it hot and high in pressure."), reveals: ["compressor"] },
      { say: t("In the combustor, fuel burns in that air and makes very hot gas."), reveals: ["combustor"] },
      { say: t("The hot gas spins the turbine, which drives the fan and the compressor."), reveals: ["turbine"] },
      { say: t("Then the gas rushes out of the nozzle, and that pushes the engine forward."), reveals: ["nozzle"] },
    ],
  };
};


const earth3d = (): Scene => {
  const t = sceneText("earth3d");
  return {
    id: "earth3d",
    subject: "other",
    topic: "earth3d",
    concept: "object3d",
    objectId: "earth",
    provenance: "unreviewed",
    title: t("Layers of the Earth"),
    parts: [
      { id: "crust", label: t("Crust"), meaning: t("The thin, rocky outer layer where we live. It is thinnest under the oceans.") },
      { id: "mantle", label: t("Mantle"), meaning: t("A thick layer of hot rock under the crust. It is solid, but it can flow very slowly.") },
      { id: "outer", label: t("Outer core"), meaning: t("A layer of liquid metal, mostly iron and nickel, that is extremely hot.") },
      { id: "inner", label: t("Inner core"), meaning: t("A solid ball of iron and nickel at the centre. The pressure is so huge that it stays solid even though it is very hot.") },
    ],
    beats: [
      { say: t("The Earth is made of layers. On the outside is the crust, the thin rocky skin we live on."), reveals: ["crust"] },
      { say: t("Below it is the mantle, a thick layer of hot rock that flows very slowly."), reveals: ["mantle"] },
      { say: t("Next comes the outer core, made of liquid metal."), reveals: ["outer"] },
      { say: t("And at the very centre is the inner core, a solid ball of iron and nickel."), reveals: ["inner"] },
    ],
  };
};

const atom3d = (): Scene => {
  const t = sceneText("atom3d");
  return {
    id: "atom3d",
    subject: "chemistry",
    topic: "atom3d",
    concept: "object3d",
    objectId: "atom",
    provenance: "unreviewed",
    title: t("A carbon atom"),
    parts: [
      { id: "protons", label: t("Protons"), meaning: t("Protons have a positive charge. The number of protons decides which element an atom is. Carbon has 6.") },
      { id: "neutrons", label: t("Neutrons"), meaning: t("Neutrons have no charge. They share the nucleus with the protons.") },
      { id: "shells", label: t("Electron shells"), meaning: t("Electrons move around the nucleus in layers called shells. The first shell holds up to 2 electrons and the second up to 8.") },
      { id: "electrons", label: t("Electrons"), meaning: t("Electrons have a negative charge. A carbon atom has 6: 2 in the first shell and 4 in the second.") },
    ],
    beats: [
      { say: t("At the centre of an atom is the nucleus. It holds positive particles called protons. Carbon has 6."), reveals: ["protons"] },
      { say: t("Next to them are neutrons, which have no charge."), reveals: ["neutrons"] },
      { say: t("Around the nucleus are layers called shells."), reveals: ["shells"] },
      { say: t("Negative electrons move in those shells. Carbon has 6: 2 in the first shell and 4 in the second."), reveals: ["electrons"] },
    ],
  };
};

const water3d = (): Scene => {
  const t = sceneText("water3d");
  return {
    id: "water3d",
    subject: "chemistry",
    topic: "water3d",
    concept: "object3d",
    objectId: "water-molecule", // built from a table of atoms and bonds: see scene/molecules.ts
    provenance: "unreviewed",
    title: t("A water molecule"),
    parts: [
      { id: "oxygen", label: t("Oxygen atom"), meaning: t("The larger atom in the middle. It pulls the shared electrons a little towards itself.") },
      { id: "hydrogen", label: t("Hydrogen atoms"), meaning: t("Two small atoms. Each one shares a pair of electrons with the oxygen.") },
      { id: "bonds", label: t("Bonds"), meaning: t("The bonds hold the atoms together. The angle between them is about 104.5 degrees, so the molecule is bent, not straight.") },
    ],
    beats: [
      { say: t("Water is H2O: one oxygen atom and two hydrogen atoms. Here is the oxygen."), reveals: ["oxygen"] },
      { say: t("And here are the two hydrogen atoms."), reveals: ["hydrogen"] },
      { say: t("Bonds join them, at an angle of about 104.5 degrees, so the molecule is bent."), reveals: ["bonds"] },
    ],
  };
};

const flower3d = (): Scene => {
  const t = sceneText("flower3d");
  return {
    id: "flower3d",
    subject: "biology",
    topic: "flower3d",
    concept: "object3d",
    objectId: "flower",
    provenance: "unreviewed",
    title: t("Parts of a flower"),
    parts: [
      { id: "stem", label: t("Stem"), meaning: t("The stem holds the flower up. It carries water and food between the roots and the leaves.") },
      { id: "leaf", label: t("Leaf"), meaning: t("Leaves make food for the plant, using sunlight.") },
      { id: "sepals", label: t("Sepals"), meaning: t("Small green parts under the petals. They protect the flower while it is still a bud.") },
      { id: "petals", label: t("Petals"), meaning: t("The colourful petals attract insects such as bees to the flower.") },
      { id: "stamens", label: t("Stamens"), meaning: t("The male parts. Each stamen has an anther that makes pollen.") },
      { id: "carpel", label: t("Carpel"), meaning: t("The female part. Pollen lands on the stigma at the top. The ovary at the bottom holds ovules that can become seeds.") },
    ],
    beats: [
      { say: t("A flower grows on a stem, which holds it up and carries water and food."), reveals: ["stem"] },
      { say: t("Leaves make food for the plant."), reveals: ["leaf"] },
      { say: t("Small green sepals protect the flower when it is a bud."), reveals: ["sepals"] },
      { say: t("Colourful petals attract insects."), reveals: ["petals"] },
      { say: t("The stamens are the male parts. Their anthers make pollen."), reveals: ["stamens"] },
      { say: t("In the middle is the carpel, the female part. Pollen lands on its stigma, and seeds can grow in the ovary."), reveals: ["carpel"] },
    ],
  };
};

const solar3d = (): Scene => {
  const t = sceneText("solar3d");
  return {
    id: "solar3d",
    subject: "physics",
    topic: "solar3d",
    concept: "object3d",
    objectId: "solar",
    provenance: "unreviewed",
    title: t("Earth, Moon and Sun"),
    parts: [
      { id: "sun", label: t("Sun"), meaning: t("A star at the centre of our solar system. It gives us light and heat.") },
      { id: "orbit", label: t("Earth's orbit"), meaning: t("Earth travels around the Sun along this path. One trip takes about a year.") },
      { id: "earth", label: t("Earth"), meaning: t("Our planet. It spins once about every 24 hours, which gives us day and night.") },
      { id: "axis", label: t("Earth's tilt"), meaning: t("Earth's axis is tilted by about 23.5 degrees. This tilt is why we have seasons.") },
      { id: "moon", label: t("Moon"), meaning: t("The Moon travels around the Earth about once a month.") },
    ],
    beats: [
      { say: t("This picture is not to scale. In the middle is the Sun, a star that gives us light and heat."), reveals: ["sun"] },
      { say: t("Earth travels around the Sun along this path. One trip takes about a year."), reveals: ["orbit"] },
      { say: t("As it goes, Earth spins once about every 24 hours, which gives us day and night."), reveals: ["earth"] },
      { say: t("Its axis is tilted by about 23.5 degrees, and that tilt gives us the seasons."), reveals: ["axis"] },
      { say: t("And the Moon travels around the Earth about once a month."), reveals: ["moon"] },
    ],
  };
};

const lever3d = (): Scene => {
  const t = sceneText("lever3d");
  return {
    id: "lever3d",
    subject: "physics",
    topic: "lever3d",
    concept: "object3d",
    objectId: "lever",
    provenance: "unreviewed",
    title: t("A lever"),
    parts: [
      { id: "beam", label: t("Beam"), meaning: t("The stiff bar that turns around the fulcrum.") },
      { id: "fulcrum", label: t("Fulcrum"), meaning: t("The pivot the beam turns on.") },
      { id: "load", label: t("Load"), meaning: t("The weight you want to move.") },
      { id: "effort", label: t("Effort"), meaning: t("The force you push with. The further the effort is from the fulcrum, the less force you need.") },
    ],
    beats: [
      { say: t("A lever is a stiff bar that can turn."), reveals: ["beam"] },
      { say: t("It turns around a pivot called the fulcrum."), reveals: ["fulcrum"] },
      { say: t("On one side is the load, the weight you want to move."), reveals: ["load"] },
      { say: t("On the other side you push with the effort. The further you push from the fulcrum, the less force you need."), reveals: ["effort"] },
    ],
  };
};

const dna3d = (): Scene => {
  const t = sceneText("dna3d");
  return {
    id: "dna3d",
    subject: "biology",
    topic: "dna3d",
    concept: "object3d",
    objectId: "dna",
    provenance: "unreviewed",
    title: t("DNA double helix"),
    parts: [
      { id: "strand1", label: t("First strand"), meaning: t("One of the two long strands. Each strand is a backbone made of sugar and phosphate.") },
      { id: "strand2", label: t("Second strand"), meaning: t("The other strand winds round the first. Together they make a twisted ladder called a double helix.") },
      { id: "pairs", label: t("Base pairs"), meaning: t("The rungs of the ladder are pairs of bases. A always pairs with T, and C always pairs with G.") },
    ],
    beats: [
      { say: t("DNA is made of two long strands. Here is the first."), reveals: ["strand1"] },
      { say: t("The second winds round it, making a twisted ladder called a double helix."), reveals: ["strand2"] },
      { say: t("The rungs are pairs of bases. A always pairs with T, and C always pairs with G."), reveals: ["pairs"] },
    ],
  };
};

/** Built once so each scene's text keys are registered exactly once. */
export const SCENES: Scene[] = [photosynthesis(), butterfly(), acids(), watercycle(), inventions(), solving(), circuits(), circuit3d(), plantcell3d(), animalcell3d(), heart3d(), lungs3d(), eye3d(), neuron3d(), kidney3d(), roots3d(), glucose3d(), carbondioxide3d(), methane3d(), ammonia3d(), oxygengas3d(), hydrogengas3d(), cube3d(), cuboid3d(), prism3d(), pyramid3d(), cylinder3d(), cone3d(), sphere3d(), jetengine3d(), earth3d(), atom3d(), water3d(), flower3d(), solar3d(), lever3d(), dna3d()];

export function sceneById(id: string): Scene | undefined {
  return SCENES.find((s) => s.id === id) ?? dynamicScene(id);
}

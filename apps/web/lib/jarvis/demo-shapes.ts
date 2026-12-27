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
    match: /plant cell|chloroplast|cell wall|vacuole/i,
    example: "plant-cell",
    // a plant cell built by maths (see scene/cells3d.ts)
    object: "plant-cell",
    title: "Inside a plant cell",
    parts: {
      "cell-wall": ["Cell wall", "A stiff outer box that gives the plant cell its shape and strength."],
      "cell-membrane": ["Cell membrane", "A thin skin just inside the wall. It controls what goes in and out."],
      nucleus: ["Nucleus", "The control centre. It holds the instructions (DNA) for the whole cell."],
      chloroplast: ["Chloroplast", "Green parts that use sunlight to make sugar and oxygen."],
      mitochondrion: ["Mitochondrion", "Releases energy from sugar so the cell can work."],
      vacuole: ["Vacuole", "A big bag of water that keeps the cell firm."],
    },
    beats: [
      ["A plant cell lives inside a stiff box called the cell wall. It gives the cell its shape and helps the plant stand up. Animal cells do not have one.", ["cell-wall"], [{ kind: "glow", part: "cell-wall", tone: "teal" }]],
      ["Just inside the wall is the cell membrane, a thin skin that controls what goes in and out.", ["cell-membrane"], [{ kind: "glow", part: "cell-membrane", tone: "info" }]],
      ["Inside is the nucleus, the control centre. It holds the instructions, called DNA, that tell the cell what to do and how to grow.", ["nucleus"], [{ kind: "focus", part: "nucleus" }, { kind: "glow", part: "nucleus", tone: "info" }]],
      ["These green ovals are chloroplasts. They catch sunlight and use it, with water and carbon dioxide, to make sugar. They also give out oxygen. This is how a plant makes its own food.", ["chloroplast"], [{ kind: "glow", part: "chloroplast", tone: "teal" }, { kind: "pulse", part: "chloroplast" }]],
      ["The orange mitochondria release energy from that sugar. Watch the sugar travel from the chloroplasts to the mitochondria, where it is used to power the cell.", ["mitochondrion"], [{ kind: "flow", via: ["chloroplast", "mitochondrion"], tone: "warning" }, { kind: "pulse", part: "mitochondrion" }]],
      ["The biggest space is the vacuole, a bag full of water. When it is full it pushes against the wall and keeps the cell firm. A plant that is short of water goes floppy because its vacuoles shrink.", ["vacuole"], [{ kind: "focus", part: "vacuole" }, { kind: "pulse", part: "vacuole", speed: "slow" }]],
    ],
  },
  {
    match: /animal cell|human cell|golgi|mitochondri|organelle|cell/i,
    example: "animal-cell",
    // an animal cell built by maths (see scene/cells3d.ts)
    object: "animal-cell",
    title: "Inside an animal cell",
    parts: {
      "cell-membrane": ["Cell membrane", "A thin, flexible skin that decides what gets in and out."],
      nucleus: ["Nucleus", "The control centre. It holds the instructions (DNA) for the whole cell."],
      mitochondrion: ["Mitochondrion", "The powerhouse: it releases energy from food."],
      "endoplasmic-reticulum": ["Endoplasmic reticulum", "Folded tubes that help build and move proteins."],
      "golgi-body": ["Golgi body", "Sorts, packs and sends off what the cell has made."],
      lysosome: ["Lysosome", "A small clean-up bag that breaks down waste."],
    },
    beats: [
      ["An animal cell is wrapped in a thin, flexible skin called the cell membrane. It lets in food and oxygen and lets out waste, and it keeps everything else inside.", ["cell-membrane"], [{ kind: "glow", part: "cell-membrane", tone: "danger" }]],
      ["In the middle is the nucleus, the control centre. It holds the instructions, called DNA, that tell the cell what to make and when to divide.", ["nucleus"], [{ kind: "focus", part: "nucleus" }, { kind: "glow", part: "nucleus", tone: "info" }]],
      ["The orange mitochondria are the powerhouses. They release energy from food, and this is why cells that do a lot of work, like muscle cells, have many of them.", ["mitochondrion"], [{ kind: "pulse", part: "mitochondrion" }, { kind: "glow", part: "mitochondrion", tone: "warning" }]],
      ["Wrapped around the nucleus are folded tubes, the endoplasmic reticulum. It helps build proteins and sends them on their way.", ["endoplasmic-reticulum"], [{ kind: "focus", part: "endoplasmic-reticulum" }, { kind: "glow", part: "endoplasmic-reticulum", tone: "info" }]],
      ["The Golgi body works like a post office. It sorts and packs what the cell has made and sends it out. Watch a parcel travel from the reticulum, through the Golgi body, to the membrane.", ["golgi-body"], [{ kind: "flow", via: ["endoplasmic-reticulum", "golgi-body", "cell-membrane"], tone: "warning" }, { kind: "pulse", part: "golgi-body" }]],
      ["Last, the green lysosomes are the clean-up crew. They hold strong juices that break down worn-out parts and waste so the cell stays tidy.", ["lysosome"], [{ kind: "glow", part: "lysosome", tone: "teal" }, { kind: "pulse", part: "lysosome" }]],
    ],
  },
  {
    match: /water molecule|h2o/i,
    example: "water-molecule",
    // a molecule drawn from a table of atoms and bonds (see scene/molecules.ts)
    object: "water-molecule",
    title: "A water molecule",
    parts: {
      oxygen: ["Oxygen atom", "The larger atom in the middle. It pulls the shared electrons a little towards itself."],
      hydrogen: ["Hydrogen atoms", "Two small atoms. Each one shares a pair of electrons with the oxygen."],
      bonds: ["Bonds", "The bonds hold the atoms together. The angle between them is about 104.5 degrees, so the molecule is bent, not straight."],
    },
    beats: [
      ["Water is H2O: one oxygen atom and two hydrogen atoms. Here is the oxygen, the larger atom.", ["oxygen"], [{ kind: "glow", part: "oxygen", tone: "danger" }]],
      ["And here are the two small hydrogen atoms. Each one shares a pair of electrons with the oxygen.", ["hydrogen"], [{ kind: "glow", part: "hydrogen", tone: "glass" }]],
      ["Bonds join them at an angle of about 104.5 degrees, so the molecule is bent, not straight. Turn it round and see.", ["bonds"], [{ kind: "glow", part: "bonds", tone: "info" }, { kind: "spin" }]],
    ],
  },
  {
    match: /carbon dioxide|co2/i,
    example: "carbon-dioxide",
    object: "carbon-dioxide",
    title: "A carbon dioxide molecule",
    parts: {
      carbon: ["Carbon atom", "The atom in the middle."],
      oxygen: ["Oxygen atoms", "Two atoms, one on each side of the carbon."],
      bonds: ["Double bonds", "Each oxygen shares two pairs of electrons with the carbon, a double bond. Drawn here as two sticks."],
    },
    beats: [
      ["Carbon dioxide is CO2: one carbon atom with two oxygen atoms. The carbon is in the middle.", ["carbon"], [{ kind: "glow", part: "carbon", tone: "neutral" }]],
      ["One oxygen atom sits on each side of the carbon.", ["oxygen"], [{ kind: "glow", part: "oxygen", tone: "danger" }]],
      ["Each oxygen is joined to the carbon by a double bond, two shared pairs of electrons. The three atoms sit in a straight line, 180 degrees apart.", ["bonds"], [{ kind: "glow", part: "bonds", tone: "info" }, { kind: "spin" }]],
    ],
  },
  {
    match: /methane|ch4/i,
    example: "methane",
    object: "methane",
    title: "A methane molecule",
    parts: {
      carbon: ["Carbon atom", "The atom in the middle."],
      hydrogen: ["Hydrogen atoms", "Four small atoms around the carbon."],
      bonds: ["Bonds", "Four single bonds, each one a shared pair of electrons."],
    },
    beats: [
      ["Methane is CH4: one carbon atom and four hydrogen atoms. The carbon is in the middle.", ["carbon"], [{ kind: "glow", part: "carbon", tone: "neutral" }]],
      ["Four hydrogen atoms surround it.", ["hydrogen"], [{ kind: "glow", part: "hydrogen", tone: "glass" }]],
      ["Four single bonds join them. The hydrogens point to the corners of a shape with four faces, a tetrahedron, about 109.5 degrees apart. Turn it to see.", ["bonds"], [{ kind: "glow", part: "bonds", tone: "info" }, { kind: "spin" }]],
    ],
  },
  {
    match: /ammonia|nh3/i,
    example: "ammonia",
    object: "ammonia",
    title: "An ammonia molecule",
    parts: {
      nitrogen: ["Nitrogen atom", "The atom at the top of the pyramid."],
      hydrogen: ["Hydrogen atoms", "Three small atoms below the nitrogen."],
      bonds: ["Bonds", "Three single bonds, each one a shared pair of electrons."],
    },
    beats: [
      ["Ammonia is NH3: one nitrogen atom and three hydrogen atoms. Here is the nitrogen.", ["nitrogen"], [{ kind: "glow", part: "nitrogen", tone: "info" }]],
      ["Three hydrogen atoms hang below it.", ["hydrogen"], [{ kind: "glow", part: "hydrogen", tone: "glass" }]],
      ["Three single bonds join them, about 107 degrees apart, making a shallow pyramid. The nitrogen also has a pair of electrons of its own that is not drawn, and it pushes the bonds into this shape.", ["bonds"], [{ kind: "glow", part: "bonds", tone: "info" }, { kind: "spin" }]],
    ],
  },
  {
    match: /oxygen molecule|oxygen gas|\bO2\b/i,
    example: "oxygen-molecule",
    object: "oxygen-molecule",
    title: "An oxygen molecule",
    parts: {
      oxygen: ["Oxygen atoms", "Two oxygen atoms."],
      bonds: ["Double bond", "The two atoms share two pairs of electrons. Drawn here as two sticks."],
    },
    beats: [
      ["The oxygen in the air is O2: two oxygen atoms joined together.", ["oxygen"], [{ kind: "glow", part: "oxygen", tone: "danger" }]],
      ["They are held by a double bond, two shared pairs of electrons, drawn as two sticks side by side.", ["bonds"], [{ kind: "glow", part: "bonds", tone: "info" }, { kind: "spin" }]],
    ],
  },
  {
    match: /hydrogen molecule|hydrogen gas|\bH2\b/i,
    example: "hydrogen-molecule",
    object: "hydrogen-molecule",
    title: "A hydrogen molecule",
    parts: {
      hydrogen: ["Hydrogen atoms", "Two small atoms."],
      bonds: ["Single bond", "The two atoms share one pair of electrons."],
    },
    beats: [
      ["Hydrogen gas is H2: two hydrogen atoms joined together. It is the simplest molecule there is.", ["hydrogen"], [{ kind: "glow", part: "hydrogen", tone: "glass" }]],
      ["They share one pair of electrons, a single bond, drawn as one stick.", ["bonds"], [{ kind: "glow", part: "bonds", tone: "info" }, { kind: "spin" }]],
    ],
  },
  {
    match: /glucose|c6h12o6|dextrose/i,
    example: "glucose",
    object: "glucose",
    title: "A glucose molecule",
    parts: {
      carbon: ["Carbon atoms", "Six carbon atoms: five in the ring and one in a side group."],
      oxygen: ["Oxygen atoms", "Six oxygen atoms: one in the ring and five in side groups that end in hydrogen (hydroxyl groups)."],
      hydrogen: ["Hydrogen atoms", "Twelve small atoms around the edge."],
      bonds: ["Bonds", "Twenty-four single bonds hold the atoms together."],
    },
    beats: [
      ["Glucose is C6H12O6: six carbon atoms, six oxygen atoms and twelve hydrogen atoms. Here are the six carbons. Five of them make a ring with one oxygen, and one sits outside it.", ["carbon"], [{ kind: "glow", part: "carbon", tone: "neutral" }]],
      ["These are the six oxygen atoms. One is in the ring. The other five are in side groups, each one an oxygen joined to a hydrogen, called a hydroxyl group.", ["oxygen"], [{ kind: "glow", part: "oxygen", tone: "danger" }]],
      ["And here are the twelve hydrogen atoms, around the edge of the molecule.", ["hydrogen"], [{ kind: "glow", part: "hydrogen", tone: "glass" }]],
      ["Single bonds join everything together. The ring is not flat: it is shaped like a chair, with the side groups sticking out to the side. Turn it round to see.", ["bonds"], [{ kind: "glow", part: "bonds", tone: "info" }, { kind: "spin" }]],
    ],
  },
  {
    match: /\bcube\b/i,
    example: "cube",
    object: "cube",
    title: "A cube",
    parts: {
      "faces": ["Faces", "The flat surfaces of the solid."],
      "edges": ["Edges", "The lines where two faces meet."],
      "vertices": ["Vertices", "The corners, where edges meet."],
    },
    beats: [
      ["A cube has six faces. Every face is a square, and all of them are the same size.", ["faces"], [{ kind: "glow", part: "faces", tone: "teal" }]],
      ["It has twelve edges, and every edge is the same length.", ["edges"], [{ kind: "glow", part: "edges", tone: "neutral" }]],
      ["And it has eight corners. Count them as you turn it. Corners minus edges plus faces is 8 minus 12 plus 6, which is 2. If its side is 2, its volume is 2 times 2 times 2, which is 8.", ["vertices"], [{ kind: "glow", part: "vertices", tone: "warning" }, { kind: "spin" }]],
    ],
  },
  {
    match: /cuboid|rectangular box/i,
    example: "cuboid",
    object: "cuboid",
    title: "A cuboid",
    parts: {
      "faces": ["Faces", "The flat surfaces of the solid."],
      "edges": ["Edges", "The lines where two faces meet."],
      "vertices": ["Vertices", "The corners, where edges meet."],
    },
    beats: [
      ["A cuboid is like a box. It has six faces, and every face is a rectangle.", ["faces"], [{ kind: "glow", part: "faces", tone: "teal" }]],
      ["It has twelve edges, in three different lengths: the length, the width and the height. Four edges share each length.", ["edges"], [{ kind: "glow", part: "edges", tone: "neutral" }]],
      ["It has eight corners. Its volume is length times width times height. Here that is 3 times 1.5 times 2, which is 9.", ["vertices"], [{ kind: "glow", part: "vertices", tone: "warning" }, { kind: "spin" }]],
    ],
  },
  {
    match: /triangular prism/i,
    example: "triangular-prism",
    object: "triangular-prism",
    title: "A triangular prism",
    parts: {
      "faces": ["Faces", "The flat surfaces of the solid."],
      "edges": ["Edges", "The lines where two faces meet."],
      "vertices": ["Vertices", "The corners, where edges meet."],
    },
    beats: [
      ["A triangular prism has five faces: two triangles at the ends and three rectangles along the sides.", ["faces"], [{ kind: "glow", part: "faces", tone: "teal" }]],
      ["It has nine edges: three around each triangle, and three joining the two triangles.", ["edges"], [{ kind: "glow", part: "edges", tone: "neutral" }]],
      ["It has six corners. Corners minus edges plus faces is 6 minus 9 plus 5, which is 2. Its volume is the area of the triangle times the length.", ["vertices"], [{ kind: "glow", part: "vertices", tone: "warning" }, { kind: "spin" }]],
    ],
  },
  {
    match: /pyramid/i,
    example: "square-pyramid",
    object: "square-pyramid",
    title: "A square pyramid",
    parts: {
      "faces": ["Faces", "The flat surfaces of the solid."],
      "edges": ["Edges", "The lines where two faces meet."],
      "vertices": ["Vertices", "The corners, where edges meet."],
    },
    beats: [
      ["A square pyramid has five faces: a square base and four triangles that meet at the top.", ["faces"], [{ kind: "glow", part: "faces", tone: "teal" }]],
      ["It has eight edges: four around the base and four rising to the top.", ["edges"], [{ kind: "glow", part: "edges", tone: "neutral" }]],
      ["It has five corners. Corners minus edges plus faces is 5 minus 8 plus 5, which is 2. Its volume is one third of the base area times the height.", ["vertices"], [{ kind: "glow", part: "vertices", tone: "warning" }, { kind: "spin" }]],
    ],
  },
  {
    match: /cylinder/i,
    example: "cylinder",
    object: "cylinder",
    title: "A cylinder",
    parts: {
      "bases": ["Bases", "The two flat circular ends."],
      "curved-surface": ["Curved surface", "The surface that goes round the side."],
      "height": ["Height", "The distance between the two ends."],
      "radius": ["Radius", "The distance from the middle of an end to its edge."],
    },
    beats: [
      ["A cylinder has two flat circular ends, called its bases.", ["bases"], [{ kind: "glow", part: "bases", tone: "teal" }]],
      ["Between them is one curved surface that goes round the side.", ["curved-surface"], [{ kind: "glow", part: "curved-surface", tone: "warning" }]],
      ["The height is the distance between the two bases.", ["height"], [{ kind: "glow", part: "height", tone: "danger" }]],
      ["The radius is the distance from the middle of a base to its edge. The volume is pi times the radius squared times the height.", ["radius"], [{ kind: "glow", part: "radius", tone: "teal" }, { kind: "spin" }]],
    ],
  },
  {
    match: /\bcone\b/i,
    example: "cone",
    object: "cone",
    title: "A cone",
    parts: {
      "base": ["Base", "The flat circular end."],
      "curved-surface": ["Curved surface", "The surface that slopes up to the point."],
      "apex": ["Apex", "The point at the top."],
      "height": ["Height", "The straight distance from the middle of the base up to the apex."],
      "radius": ["Radius", "The distance from the middle of the base to its edge."],
    },
    beats: [
      ["A cone has one flat circular end, called its base.", ["base"], [{ kind: "glow", part: "base", tone: "teal" }]],
      ["A curved surface slopes up from the base to a point.", ["curved-surface"], [{ kind: "glow", part: "curved-surface", tone: "warning" }]],
      ["The point at the top is called the apex.", ["apex"], [{ kind: "glow", part: "apex", tone: "neutral" }]],
      ["The height is the straight distance from the middle of the base up to the apex.", ["height"], [{ kind: "glow", part: "height", tone: "danger" }]],
      ["The radius is the distance from the middle of the base to its edge. The volume of a cone is one third of pi times the radius squared times the height.", ["radius"], [{ kind: "glow", part: "radius", tone: "teal" }, { kind: "spin" }]],
    ],
  },
  {
    match: /\bsphere\b/i,
    example: "sphere",
    object: "sphere",
    title: "A sphere",
    parts: {
      "surface": ["Surface", "The curved surface, the same distance from the centre everywhere."],
      "centre": ["Centre", "The point in the middle."],
      "radius": ["Radius", "The distance from the centre to the surface."],
    },
    beats: [
      ["A sphere is a perfectly round solid. It has one curved surface and no edges or corners.", ["surface"], [{ kind: "glow", part: "surface", tone: "teal" }]],
      ["Every point on the surface is the same distance from the centre.", ["centre"], [{ kind: "glow", part: "centre", tone: "warning" }]],
      ["That distance is the radius. The volume of a sphere is four thirds times pi times the radius cubed.", ["radius"], [{ kind: "glow", part: "radius", tone: "danger" }, { kind: "spin" }]],
    ],
  },
  {
    match: /human eye|\beye\b|retina|cornea/i,
    example: "eye",
    // a human eye built by maths (see scene/eye3d.ts)
    object: "eye",
    title: "How the eye sees",
    parts: {
      sclera: ["Sclera", "The tough white outer wall of the eyeball."],
      cornea: ["Cornea", "The clear window at the front. It bends the light that enters."],
      iris: ["Iris", "The coloured ring. It makes the pupil wider or narrower."],
      pupil: ["Pupil", "The opening in the middle of the iris where light goes in."],
      lens: ["Lens", "Focuses the light onto the retina, and changes shape to see near and far."],
      "ciliary-muscle": ["Ciliary muscle", "A ring of muscle that changes the shape of the lens."],
      "vitreous-humour": ["Vitreous humour", "A clear jelly that fills the eye and keeps it round."],
      retina: ["Retina", "The layer at the back that senses light and turns it into signals."],
      "optic-nerve": ["Optic nerve", "Carries the signals from the retina to the brain."],
    },
    beats: [
      ["The eye is a ball. Its tough white outer wall is the sclera, and at the front is a clear window called the cornea. Light enters through the cornea, which bends it first.", ["sclera", "cornea"], [{ kind: "glow", part: "cornea", tone: "glass" }]],
      ["Behind the cornea is the iris, the coloured part, with a hole in the middle called the pupil. The iris makes the pupil smaller in bright light and bigger in dim light, to control how much light gets in.", ["iris", "pupil"], [{ kind: "glow", part: "iris", tone: "info" }, { kind: "pulse", part: "pupil", amount: "large" }]],
      ["Behind the pupil is the lens. It focuses the light. A ring of ciliary muscle round it changes its shape: thicker to look at something near, thinner for something far away.", ["lens", "ciliary-muscle"], [{ kind: "focus", part: "lens" }, { kind: "glow", part: "ciliary-muscle", tone: "danger" }]],
      ["The space behind the lens is filled with a clear jelly, the vitreous humour. It keeps the eyeball round and lets the light pass through.", ["vitreous-humour"], [{ kind: "flow", via: ["cornea", "lens", "retina"], tone: "warning" }]],
      ["The light lands on the retina, at the back, which has cells that sense it. They send signals along the optic nerve to the brain, and the brain makes the picture you see.", ["retina", "optic-nerve"], [{ kind: "glow", part: "retina", tone: "danger" }, { kind: "flow", via: ["retina", "optic-nerve"], tone: "info" }]],
    ],
  },
  {
    match: /neuron|nerve cell|\baxon\b|dendrite|synapse/i,
    example: "neuron",
    // a nerve cell built by maths (see scene/neuron3d.ts)
    object: "neuron",
    title: "How a neuron passes a signal",
    parts: {
      dendrites: ["Dendrites", "Branching fibres that receive signals from other cells."],
      "cell-body": ["Cell body", "Holds the nucleus and keeps the cell alive."],
      nucleus: ["Nucleus", "Holds the cell's instructions."],
      axon: ["Axon", "A long fibre that carries the signal away from the cell body."],
      "myelin-sheath": ["Myelin sheath", "A fatty wrapping, in segments, that makes the signal travel faster."],
      "axon-terminals": ["Axon terminals", "The branched end that passes the signal on to the next cell."],
    },
    beats: [
      ["A neuron is a nerve cell. This is its cell body, with the nucleus inside it, which holds the cell's instructions.", ["cell-body", "nucleus"], [{ kind: "glow", part: "cell-body", tone: "info" }]],
      ["On the left, branching fibres called dendrites receive signals from other cells and send them to the cell body.", ["dendrites"], [{ kind: "glow", part: "dendrites", tone: "warning" }, { kind: "flow", via: ["dendrites", "cell-body"], tone: "warning" }]],
      ["One long fibre, the axon, carries the signal away from the cell body, to the right.", ["axon"], [{ kind: "flow", via: ["cell-body", "axon"], tone: "warning" }]],
      ["Many axons are wrapped in a fatty layer, the myelin sheath. It has small gaps, and the signal jumps from gap to gap, which makes it much faster.", ["myelin-sheath"], [{ kind: "glow", part: "myelin-sheath", tone: "glass" }]],
      ["At the far end the axon branches into axon terminals, which pass the signal on to the next cell.", ["axon-terminals"], [{ kind: "flow", via: ["axon", "axon-terminals"], tone: "warning" }, { kind: "pulse", part: "axon-terminals" }]],
    ],
  },
  {
    match: /kidney|renal/i,
    example: "kidney",
    // a human kidney built by maths (see scene/kidney3d.ts)
    object: "kidney",
    title: "How the kidney cleans blood",
    parts: {
      cortex: ["Cortex", "The outer layer of the kidney."],
      medulla: ["Medulla", "Cone-shaped pyramids inside the cortex."],
      "renal-pelvis": ["Renal pelvis", "A funnel that collects the urine."],
      ureter: ["Ureter", "The tube that carries urine down to the bladder."],
      "renal-artery": ["Renal artery", "Brings blood in to be cleaned."],
      "renal-vein": ["Renal vein", "Takes the cleaned blood away."],
    },
    beats: [
      ["Your two kidneys clean your blood. Here is one, seen through its outer layer, the cortex.", ["cortex"], [{ kind: "glow", part: "cortex", tone: "danger" }]],
      ["Blood arrives through the renal artery, and the cleaned blood leaves through the renal vein.", ["renal-artery", "renal-vein"], [{ kind: "flow", via: ["renal-artery", "cortex"], tone: "danger" }, { kind: "flow", via: ["cortex", "renal-vein"], tone: "info" }]],
      ["Inside is the medulla, made of cone-shaped pyramids. Tiny filters called nephrons run through the cortex and medulla and do the cleaning.", ["medulla"], [{ kind: "glow", part: "medulla", tone: "warning" }]],
      ["The waste, with extra water, is called urine. It drips into the renal pelvis, a funnel that collects it.", ["renal-pelvis"], [{ kind: "flow", via: ["medulla", "renal-pelvis"], tone: "warning" }]],
      ["From the pelvis the urine travels down the ureter to the bladder.", ["ureter"], [{ kind: "flow", via: ["renal-pelvis", "ureter"], tone: "warning" }]],
    ],
  },
  {
    match: /(?<!square |cube )\broots\b(?! of (an? |the )?(equation|quadratic|polynomial|number))|taproot|root system|root hairs?/i,
    example: "roots",
    // a plant's root system grown by the branching kit (see scene/roots3d.ts, scene/kit/tree.ts)
    object: "roots",
    title: "How roots drink",
    parts: {
      "primary-root": ["Main root", "The thick root that grows straight down and holds the plant in place."],
      "lateral-roots": ["Side roots", "Branches that spread out from the main root and reach more soil."],
      "root-hairs": ["Root hairs", "Tiny threads on the side roots that soak up water and minerals."],
      "root-cap": ["Root cap", "A hood over the tip that protects it as it pushes through soil."],
    },
    beats: [
      ["A plant's roots hold it in the ground and drink for it. Here are the roots of one plant, drawn from the soil line down.", ["primary-root"], [{ kind: "glow", part: "primary-root", tone: "warning" }]],
      ["The main root grows straight down. Smaller side roots branch off it, and then branch again, so the roots reach a lot of soil.", ["lateral-roots"], [{ kind: "glow", part: "lateral-roots", tone: "info" }]],
      ["On the tips of the side roots are tiny root hairs. They are what soak up water and minerals from the soil.", ["root-hairs"], [{ kind: "glow", part: "root-hairs", tone: "teal" }, { kind: "pulse", part: "root-hairs" }]],
      ["At the very tip is the root cap. It protects the growing tip as it pushes down through the soil.", ["root-cap"], [{ kind: "glow", part: "root-cap", tone: "danger" }]],
      ["The water and minerals travel from the root hairs, up through the main root, to the rest of the plant.", [], [{ kind: "flow", via: ["root-hairs", "lateral-roots", "primary-root"], tone: "info" }]],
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

import { askCopy } from "./copy.ask.en";
import type { AskFn } from "./ask-types";
import { fromBody, type DrawFn, type DrawResult } from "./draw";
import { demoObjectWire } from "./demo-shapes";

/**
 * DEMO MODE (NEXT_PUBLIC_JARVIS_DEMO=true): lets the whole "idea question" flow be tried without a model key. It answers ONE
 * question (about how a vaccine works) with a fixed example and declines everything else. It is not a model and never calls one;
 * the picture still goes through the same scene checker, the same drawing, voice and tap-to-ask as a real answer, and the screen
 * says plainly that it is a demo. Off unless exactly "true", and never on by default, even in development.
 */
export const DEMO_QUESTION_HINT = "how does a vaccine work";

const IS_VACCINE = /vaccin|immuni[sz]/i;

/** What a real server would send for that question: the same wire format the live planner returns. */
export const DEMO_WIRE = {
  kind: "scene",
  scene: {
    concept: "process",
    title: "How a vaccine works",
    loop: false,
    provenance: "model",
    stages: [
      { id: "s1", label: "A safe piece of the germ", meaning: "A vaccine contains a harmless piece, or a weakened form, of a germ. It cannot give you the disease." },
      { id: "s2", label: "The body spots it", meaning: "Immune cells notice the unfamiliar piece and raise the alarm." },
      { id: "s3", label: "Antibodies are made", meaning: "The body makes antibodies, and special memory cells that remember the germ." },
      { id: "s4", label: "Ready for the real germ", meaning: "If the real germ ever arrives, the body recognises it quickly and fights it before it can make you very ill." },
    ],
    beats: [
      { say: "A vaccine trains your body before the real germ ever arrives. It starts with a safe piece of the germ.", reveals: ["s1"] },
      { say: "Your immune system spots that piece and sounds the alarm.", reveals: ["s2"] },
      { say: "It makes antibodies, and memory cells that remember the germ.", reveals: ["s3"] },
      { say: "So if the real germ comes later, your body is ready and fights it fast.", reveals: ["s4"] },
    ],
  },
};

export const drawDemo: DrawFn = async (question): Promise<DrawResult> => {
  await new Promise((r) => setTimeout(r, 700)); // a moment, like a real call, so the "Drawing it..." state is visible
  const object = demoObjectWire(question);
  if (object) return fromBody(object);
  if (!IS_VACCINE.test(question)) return { ok: false, reason: "declined" };
  return fromBody(DEMO_WIRE);
};

export const askDemo: AskFn = async (question) => {
  await new Promise((r) => setTimeout(r, 700));
  if (!IS_VACCINE.test(question)) return { ok: false, reason: "error" };
  return {
    ok: true,
    text: "A vaccine shows your body a harmless piece of a germ, so your immune system can practise against it. It learns to make antibodies and remembers the germ. Later, if the real germ arrives, your body can fight it quickly.",
    label: askCopy["ask.label"],
  };
};
